#!/usr/bin/env python3
"""Plan or replay one operator-funded Return Ledger demo on Aevum."""
import argparse
import fcntl
import json
import re
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "contracts" / "script"))
import return_ledger_demo as demo

DEPLOYMENT = demo.EVIDENCE / "deployment-0x39da16012651c453b34703a416053f03cfd9f472.json"
INDEX = demo.EVIDENCE / "live-returns.json"
ORDERED_SKU = "CERAMIC-MUG"
MIN_DEPOSIT = 20_000
MAX_DEPOSIT = 200_000
WINDOW = 600
POLICY_DECISIONS = ["Executed", "UnknownClaim", "AlreadyRefunded", "InsufficientEscrow", "PerClaimLimit", "DailyLimit"]


def review(intake):
    if intake["returned_sku"] != intake["ordered_sku"]:
        return {"route": "reject", "reason": "The returned SKU differs from the paid order."}
    if intake["damage_evidence"] == "missing":
        return {"route": "hold", "reason": "The SKU matches, but the intake lacks a damage record."}
    return {"route": "auto", "reason": "The SKU matches and the demo intake records damage. The contract checks refund eligibility."}


def plan(ledger):
    block = demo.latest_block()
    balance = demo.call(demo.TOKEN, "balanceOf(address)", demo.BUYER, block=block["number"])[0]
    deposit = min(balance, MAX_DEPOSIT)
    demo.require(deposit >= MIN_DEPOSIT, f"Buyer has {balance} tUSD8 units; at least {MIN_DEPOSIT} are required.")
    price = demo.gas_price()
    for role, transactions in (("merchant", 2), ("agent", 3)):
        demo.require(
            demo.native_balance(demo.ROLES[role][1]) >= price * demo.GAS_CAP * transactions,
            f"Insufficient {role} gas for the demo.",
        )
    return {
        "chain_id": demo.CHAIN,
        "contract": ledger,
        "balance_block": int(block["number"], 16),
        "buyer_balance_units": balance,
        "deposit_units": deposit,
        "claim_units": deposit // 2,
        "pay_before": int(block["timestamp"], 16) + WINDOW,
        "return_window_seconds": WINDOW,
    }


class LiveReturn(demo.Run):
    def __init__(self, ledger, run_id, intake, wallets):
        self.ledger, self.wallets = ledger, wallets
        self.path = demo.EVIDENCE / f".live-return-{run_id}.json"
        if self.path.is_file():
            self.data = json.loads(self.path.read_text())
            demo.require(self.data["contract"] == ledger and self.data["intake"] == intake,
                         "Resume with the same deployment and intake.")
            return
        budget = plan(ledger)
        ref = demo.keccak(f"return-ledger-live-return/order/{run_id}")
        order = f"0x{demo.call(ledger, 'orderIdFor(address,bytes32)', demo.MERCHANT, ref)[0]:064x}"
        demo.require(demo.call(ledger, "getOrder(bytes32)", order)[0] == 0,
                     "Order already exists. Recover the original journal before proceeding.")
        self.data = {
            **budget, "run_id": run_id, "order_ref": ref, "order_id": order,
            "order_path": f"/order/{order}", "intake": intake,
            "transactions": {},
        }
        self.save()

    def save(self):
        demo.write_json(self.path, self.data)

    def execute(self):
        ledger, order = self.ledger, self.data["order_id"]
        deposit, amount = self.data["deposit_units"], self.data["claim_units"]
        pay_before = self.data["pay_before"]
        buyer_topic = demo.address_word(demo.BUYER)
        self.step("create_order", "merchant",
                  lambda: demo.abi("createOrder(bytes32,uint256,uint256,uint256)", self.data["order_ref"],
                                   deposit, pay_before, WINDOW),
                  "OrderCreated(bytes32,address,uint256,uint256,uint256)",
                  [order, demo.address_word(demo.MERCHANT)], [deposit, pay_before, WINDOW])
        payment = self.step("deposit", "agent",
                            lambda: demo.pay_data(self.wallets["buyer"], ledger, order, pay_before, deposit),
                            "Paid(bytes32,address,address,uint256,uint256)", [order, buyer_topic, buyer_topic],
                            transfer=(demo.BUYER, ledger, deposit))
        payment_block = demo.latest_block(hex(payment["block"]))
        demo.require(payment_block["hash"] == payment["block_hash"], "Payment block changed. Inspect the journal.")
        returns_until = int(payment_block["timestamp"], 16) + WINDOW
        paid_order = demo.call(ledger, "getOrder(bytes32)", order, block=hex(payment["block"]))
        demo.require(paid_order[1:4] == [int(demo.BUYER, 16), int(demo.BUYER, 16), deposit]
                     and paid_order[6] == returns_until, "Unexpected paid order state.")

        if "decision" not in self.data:
            self.data.update(decision=review(self.data["intake"]), returns_until_unix=returns_until)
            self.save()
        decision = self.data["decision"]
        print(f"Intake: {decision['route']} · {decision['reason']}", flush=True)
        if decision["route"] == "reject":
            self.finish("rejected_intake", payment)
            return

        claim = demo.keccak(f"return-ledger-live-return/claim/{self.data['run_id']}")
        self.data["claim_id"] = claim
        registration = self.step(
            "register_claim", "agent",
            lambda: demo.claim_data(self.wallets["buyer"], ledger, order, claim, amount, returns_until),
            "RefundRequested(bytes32,bytes32,address,uint256)", [order, claim, buyer_topic], [amount],
        )
        if decision["route"] == "hold":
            self.finish("held_for_merchant", registration)
            return
        self.refund(claim, amount, returns_until, registration)

    def refund(self, claim, amount, returns_until, registration):
        ledger, order = self.ledger, self.data["order_id"]
        transactions = self.data["transactions"]
        if "execute_refund" not in transactions:
            epoch = self.session(amount, returns_until)
            if epoch is None:
                self.finish("held_by_policy", registration)
                return
            try:
                code, = demo.call(ledger, demo.PREVIEW, order, claim, epoch, sender=demo.AGENT)
            except demo.RpcError as error:
                # Surface known policy changes separately from RPC outages or unexpected reverts.
                for name in ("InactiveSession", "WrongSessionKey", "WrongSessionEpoch", "ReturnsClosed"):
                    if error.data == demo.keccak(f"{name}()")[:10]:
                        self.finish("held_by_policy", registration, name)
                        return
                raise
            if code != 0:
                self.finish("held_by_policy", registration, POLICY_DECISIONS[code])
                return
            self.data["preview_epoch"] = epoch
            self.save()
        epoch = self.data["preview_epoch"]

        def verify_outcome(logs):
            reject = demo.keccak(demo.REJECT)
            for log in logs:
                if log["address"].lower() == ledger and log["topics"][:1] == [reject]:
                    logged_epoch, code = demo.words(log["data"])
                    demo.require(logged_epoch == epoch and 0 < code < len(POLICY_DECISIONS),
                                 "Unexpected contract rejection.")
                    return demo.REJECT, [epoch, code], None, POLICY_DECISIONS[code]
            return demo.REFUND, [int(demo.BUYER, 16), amount, amount, epoch], (ledger, demo.BUYER, amount), "Executed"

        attempt = self.step("execute_refund", "agent", lambda: demo.abi(demo.EXECUTE, order, claim, epoch),
                            demo.REFUND, [order, claim, demo.address_word(demo.AGENT)], verify_outcome=verify_outcome)
        if attempt["decision"] == "Executed":
            self.finish("refunded", attempt, "Executed")
        else:
            self.finish("rejected_by_contract", attempt, attempt["decision"])

    def session(self, amount, returns_until):
        ledger = self.ledger
        if "grant" not in self.data:
            block = demo.latest_block()
            now = int(block["timestamp"], 16)
            key, epoch, expires, _, _, revoked = demo.call(
                ledger, "getSession(address)", demo.MERCHANT, block=block["number"],
            )
            if key and not revoked and now < expires:
                if key == int(demo.AGENT, 16):
                    return epoch
                self.data["policy_reason"] = "Another agent holds the active session."
                return None
            expires = min(returns_until, (now // 86_400 + 1) * 86_400)
            if expires - now < 60:
                self.data["policy_reason"] = "The return window or UTC day closes in under a minute."
                return None
            spent, = demo.call(ledger, "getDailySpent(address)", demo.MERCHANT, block=block["number"])
            self.data["grant"] = {"previous_epoch": epoch, "spent": spent, "expires": expires}
            self.save()

        grant = self.data["grant"]
        epoch = grant["previous_epoch"] + 1
        expires = grant["expires"]
        daily_cap = grant["spent"] + amount

        def check_grant():
            block = demo.latest_block()
            key, current_epoch, current_expiry, _, _, revoked = demo.call(
                ledger, "getSession(address)", demo.MERCHANT, block=block["number"],
            )
            now = int(block["timestamp"], 16)
            spent, = demo.call(ledger, "getDailySpent(address)", demo.MERCHANT, block=block["number"])
            demo.require(current_epoch == epoch - 1 and (not key or revoked or now >= current_expiry)
                         and spent == grant["spent"] and now < expires,
                         "The merchant policy or budget changed before the grant. Inspect the registered claim.")

        self.step("grant_session", "merchant", lambda: demo.abi("grantSession(address,uint256,uint256,uint256)",
                  demo.AGENT, amount, daily_cap, expires),
                  "SessionGranted(address,address,uint256,uint256,uint256,uint256)",
                  [demo.address_word(demo.MERCHANT), demo.address_word(demo.AGENT), demo.address_word(hex(epoch))],
                  [amount, daily_cap, expires], precheck=check_grant)
        return epoch

    def finish(self, outcome, receipt, reason=None):
        self.data["result"] = {
            "outcome": outcome, "block": receipt["block"],
            "policy_reason": reason or self.data.get("policy_reason"),
        }
        self.save()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("plan", "run"))
    parser.add_argument("--run-id", type=demo.arg_run_id, required=True)
    parser.add_argument("--returned-sku", required=True, help="Demo inventory SKU, e.g. CERAMIC-MUG")
    parser.add_argument("--damage-evidence", choices=("documented", "missing"), required=True)
    for role in demo.ROLES:
        parser.add_argument(f"--{role}-account", default=demo.ROLES[role][0])
        parser.add_argument(f"--{role}-password-file", type=demo.arg_absolute_path)
    args = parser.parse_args()
    if not re.fullmatch(r"[A-Z0-9][A-Z0-9-]{0,23}", args.returned_sku):
        parser.error("--returned-sku must be a demo SKU (1–24 uppercase letters, digits or hyphens)")
    intake = {"ordered_sku": ORDERED_SKU, "returned_sku": args.returned_sku, "damage_evidence": args.damage_evidence}
    ledger = json.loads(DEPLOYMENT.read_text())["contract"]
    demo.check_chain(ledger)
    if args.command == "plan":
        print(json.dumps({**plan(ledger), "run_id": args.run_id, "intake": intake}, indent=2))
        return
    wallets = {}
    for role in demo.ROLES:
        path = getattr(args, f"{role}_password_file")
        if not path:
            parser.error(f"run requires --{role}-password-file")
        wallets[role] = ["--account", getattr(args, f"{role}_account"), "--password-file", path]

    with (demo.EVIDENCE / ".demo.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        records = json.loads(INDEX.read_text())
        existing = next((record for record in records if record["run_id"] == args.run_id), None)
        if existing:
            demo.require(existing["intake"] == intake, "This run ID already belongs to another intake.")
            print(existing["order_path"])
            return
        for role, wallet in wallets.items():
            address = demo.ROLES[role][1]
            demo.require(demo.cast("wallet", "address", *wallet).lower() == address.lower(),
                         f"Unexpected {role} account address.")
        run = LiveReturn(ledger, args.run_id, intake, wallets)
        print(json.dumps({key: run.data[key] for key in ("balance_block", "buyer_balance_units", "deposit_units",
                                                         "claim_units", "order_path")}, indent=2), flush=True)
        run.execute()
        demo.write_json(INDEX, [*records, run.data])
        run.path.unlink()
        print(f"Recorded {run.data['result']['outcome']} in {INDEX}\n{run.data['order_path']}")


if __name__ == "__main__":
    try:
        main()
    except (demo.DemoError, OSError) as error:
        print(f"Live return: {error}", file=sys.stderr)
        sys.exit(1)
