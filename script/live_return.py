#!/usr/bin/env python3
"""Plan and record operator-funded Return Ledger orders on Aevum."""
import argparse
import fcntl
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "contracts" / "script"))
import return_ledger_demo as demo

DEPLOYMENT = demo.EVIDENCE / "deployment-0x39da16012651c453b34703a416053f03cfd9f472.json"
INDEX = demo.EVIDENCE / "live-returns.json"
SESSION_INDEX = demo.EVIDENCE / "live-session.json"
REPORT = demo.EVIDENCE / "live-order-receipts.md"
ORDERED_SKU = "CERAMIC-MUG"
MIN_DEPOSIT = 20_000
MAX_DEPOSIT = 200_000
WINDOW = 600
PER_CLAIM_CAP = 100_000
DAILY_CAP = 300_000
WEB = "https://aevum-return-ledger.vercel.app"
POLICY_DECISIONS = ["Executed", "UnknownClaim", "AlreadyRefunded", "InsufficientEscrow", "PerClaimLimit", "DailyLimit"]


def review(intake):
    if intake["returned_sku"] != intake["ordered_sku"]:
        return {"route": "reject", "reason": "The returned SKU differs from the paid order."}
    if intake["damage_evidence"] == "missing":
        return {"route": "hold", "reason": "The SKU matches, but the intake lacks a damage record."}
    return {"route": "auto", "reason": "The SKU matches and the demo intake records damage. The contract checks refund eligibility."}


def plan(ledger, orders=1):
    block = demo.latest_block()
    balance = demo.call(demo.TOKEN, "balanceOf(address)", demo.BUYER, block=block["number"])[0]
    # The aggregate plan covers full-size orders without relying on refunds to fund later deposits.
    deposit = MAX_DEPOSIT if orders > 1 else min(balance, MAX_DEPOSIT)
    required = max(MIN_DEPOSIT, deposit * orders)
    demo.require(balance >= required, f"Buyer has {balance} tUSD8 units; the plan needs {required}.")
    price = demo.gas_price()
    # Merchant: creation, manual approval and release per order, plus one policy grant.
    for role, transactions in (("merchant", 3 * orders + 1), ("agent", 3 * orders)):
        demo.require(
            demo.native_balance(demo.ROLES[role][1]) >= price * demo.GAS_CAP * transactions,
            f"Insufficient {role} gas for the demo.",
        )
    return {
        "chain_id": demo.CHAIN,
        "contract": ledger,
        "balance_block": int(block["number"], 16),
        "buyer_balance_units": balance,
        "planned_new_orders": orders,
        "max_total_deposit_units": deposit * orders,
        "deposit_units": deposit,
        "claim_units": deposit // 2,
        "pay_before": int(block["timestamp"], 16) + WINDOW,
        "return_window_seconds": WINDOW,
    }


class LiveJournal(demo.Run):
    def __init__(self, ledger, run_id, wallets):
        self.ledger, self.wallets = ledger, wallets
        self.path = demo.EVIDENCE / f".live-return-{run_id}.json"

    def load(self):
        self.data = json.loads(self.path.read_text())
        demo.require(self.data["contract"] == self.ledger, "This journal belongs to another deployment.")

    def save(self):
        demo.write_json(self.path, self.data)


class LiveReturn(LiveJournal):
    def __init__(self, ledger, run_id, intake, wallets, existing=None, checkout=False):
        super().__init__(ledger, run_id, wallets)
        if self.path.is_file():
            self.load()
            demo.require(self.data.get("intake") == intake and bool(self.data.get("checkout")) == checkout,
                         "Resume with the same command and intake.")
            return
        if existing:
            self.data = existing
            return
        budget = plan(ledger)
        ref = demo.keccak(f"return-ledger-live-return/order/{run_id}")
        order = f"0x{demo.call(ledger, 'orderIdFor(address,bytes32)', demo.MERCHANT, ref)[0]:064x}"
        demo.require(demo.call(ledger, "getOrder(bytes32)", order)[0] == 0,
                     "Order already exists. Recover the original journal before proceeding.")
        self.data = {
            **budget, "run_id": run_id, "order_ref": ref, "order_id": order,
            "order_path": f"/order/{order}", "intake": intake, "transactions": {},
        }
        if checkout:
            self.data.update(checkout=True, payment_link=f"{WEB}/order/{order}", claim_units=0)
        self.save()

    def open_order(self):
        order = self.data["order_id"]
        deposit, pay_before = self.data["deposit_units"], self.data["pay_before"]
        window = self.data["return_window_seconds"]
        self.step("create_order", "merchant",
                  lambda: demo.abi("createOrder(bytes32,uint256,uint256,uint256)", self.data["order_ref"],
                                   deposit, pay_before, window),
                  "OrderCreated(bytes32,address,uint256,uint256,uint256)",
                  [order, demo.address_word(demo.MERCHANT)], [deposit, pay_before, window])

    def pay(self):
        ledger, order = self.ledger, self.data["order_id"]
        deposit, pay_before = self.data["deposit_units"], self.data["pay_before"]
        buyer_topic = demo.address_word(demo.BUYER)
        payment = self.step("deposit", "agent",
                            lambda: demo.pay_data(self.wallets["buyer"], ledger, order, pay_before, deposit),
                            "Paid(bytes32,address,address,uint256,uint256)", [order, buyer_topic, buyer_topic],
                            transfer=(demo.BUYER, ledger, deposit))
        payment_block = demo.latest_block(hex(payment["block"]))
        demo.require(payment_block["hash"] == payment["block_hash"], "Payment block changed. Inspect the journal.")
        returns_until = int(payment_block["timestamp"], 16) + self.data["return_window_seconds"]
        paid_order = demo.call(ledger, "getOrder(bytes32)", order, block=hex(payment["block"]))
        demo.require(paid_order[1:4] == [int(demo.BUYER, 16), int(demo.BUYER, 16), deposit]
                     and paid_order[6] == returns_until, "Unexpected paid order state.")

        self.data["returns_until_unix"] = returns_until
        self.save()
        return payment

    def execute(self):
        self.open_order()
        payment = self.pay()
        ledger, order = self.ledger, self.data["order_id"]
        amount, returns_until = self.data["claim_units"], self.data["returns_until_unix"]
        buyer_topic = demo.address_word(demo.BUYER)
        if "decision" not in self.data:
            self.data["decision"] = review(self.data["intake"])
            self.save()
        decision = self.data["decision"]
        print(f"Intake: {decision['route']} · {decision['reason']}", flush=True)
        if decision["route"] == "reject":
            self.check_no_claims(payment["block"])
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

    def approve(self):
        ledger, order, claim = self.ledger, self.data["order_id"], self.data["claim_id"]
        amount = self.data["claim_units"]

        def check_approval():
            block = demo.latest_block()
            now = int(block["timestamp"], 16)
            demo.require(now < self.data["returns_until_unix"], "Return window closed before merchant approval.")
            demo.require(demo.call(ledger, "getClaim(bytes32,bytes32)", order, claim,
                                   block=block["number"]) == [amount, 0], "Expected an unpaid registered claim.")

        self.step("approve_refund", "merchant",
                  lambda: demo.abi("approveRefund(bytes32,bytes32)", order, claim),
                  demo.REFUND, [order, claim, demo.address_word(demo.MERCHANT)],
                  [int(demo.BUYER, 16), amount, amount, 0], (ledger, demo.BUYER, amount),
                  precheck=check_approval)

    def check_no_claims(self, block):
        demo.require(
            demo.call(self.ledger, "getClaimIds(bytes32,uint256)", self.data["order_id"], 0, block=hex(block))
            == [64, 0, 0], "The intake rejection must have zero registered claims.",
        )
        self.data["zero_claims_at_block"] = block
        self.save()

    def settle(self):
        ledger, order = self.ledger, self.data["order_id"]
        transactions = self.data["transactions"]
        if "settlement" not in self.data:
            block = demo.latest_block()
            state = demo.call(ledger, "getOrder(bytes32)", order, block=block["number"])
            now = int(block["timestamp"], 16)
            deadline = state[6]
            closes = datetime.fromtimestamp(deadline, timezone.utc).isoformat()
            demo.require(state[0] == int(demo.MERCHANT, 16) and state[1] == int(demo.BUYER, 16)
                         and state[3] == self.data["deposit_units"] and deadline, "Unexpected paid order state.")
            demo.require(now >= deadline, f"Return window closes at {closes}. Retry after that block timestamp.")
            demo.require(not state[8] or "release" in transactions, "Order was settled outside this run.")
            self.data["settlement"] = {
                "refunded_units": state[7], "released_units": state[3] - state[7],
            }
            self.save()
        settlement = self.data["settlement"]
        net = settlement["released_units"]
        receipt = self.step("release", "merchant", lambda: demo.abi("release(bytes32)", order),
                            "Released(bytes32,address,uint256)", [order, demo.address_word(demo.MERCHANT)], [net],
                            (ledger, demo.MERCHANT, net) if net else None)
        state = demo.call(ledger, "getOrder(bytes32)", order, block=hex(receipt["block"]))
        demo.require(state[7:] == [settlement["refunded_units"], 1], "Final order state did not reconcile.")
        if self.data.get("decision", {}).get("route") == "reject":
            self.check_no_claims(receipt["block"])
        settlement.update(order_escrow_units=0, block=receipt["block"])
        self.save()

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


def extend_session(ledger, run_id, wallets, expires):
    journal = LiveJournal(ledger, run_id, wallets)
    journal.path = demo.EVIDENCE / f".live-session-{run_id}.json"
    if journal.path.is_file():
        journal.load()
    else:
        key, epoch, current_expiry, per_claim, per_day, _ = demo.call(
            ledger, "getSession(address)", demo.MERCHANT,
        )
        demo.require(key in (0, int(demo.AGENT, 16)), "A different agent holds the merchant policy.")
        demo.require(not key or (per_claim, per_day) == (PER_CLAIM_CAP, DAILY_CAP),
                     "The current policy caps differ from the v6 demo caps.")
        demo.require(expires > max(current_expiry, demo.chain_time()), "Choose a later session expiry.")
        journal.data = {
            "chain_id": demo.CHAIN, "contract": ledger, "run_id": run_id, "order_path": "/merchant",
            "expires_at": expires, "previous_epoch": epoch, "transactions": {},
        }
        journal.save()
    demo.require(journal.data["expires_at"] == expires, "Resume with the original --expires-at.")
    previous_epoch = journal.data["previous_epoch"]

    def check_epoch():
        key, epoch, expiry, per_claim, per_day, _ = demo.call(ledger, "getSession(address)", demo.MERCHANT)
        demo.require(epoch == previous_epoch and key in (0, int(demo.AGENT, 16)) and
                     (not key or (per_claim, per_day) == (PER_CLAIM_CAP, DAILY_CAP)) and
                     expires > max(expiry, demo.chain_time()), "The merchant policy changed before extension.")

    receipt = journal.step("extend_session", "merchant",
                           lambda: demo.abi("grantSession(address,uint256,uint256,uint256)",
                                            demo.AGENT, PER_CLAIM_CAP, DAILY_CAP, expires),
                           "SessionGranted(address,address,uint256,uint256,uint256,uint256)",
                           [demo.address_word(demo.MERCHANT), demo.address_word(demo.AGENT),
                            demo.address_word(hex(previous_epoch + 1))], [PER_CLAIM_CAP, DAILY_CAP, expires],
                           precheck=check_epoch)
    state = demo.call(ledger, "getSession(address)", demo.MERCHANT, block=hex(receipt["block"]))
    demo.require(state == [int(demo.AGENT, 16), previous_epoch + 1, expires, PER_CLAIM_CAP, DAILY_CAP, 0],
                 "The new session does not match the planned policy.")
    demo.write_json(SESSION_INDEX, journal.data)
    journal.path.unlink()


def write_report(records):
    lines = ["# Live order receipts", "", "Each row links to the Aevum receipt verified by the operator runner.", ""]
    for record in records:
        order = record["order_path"]
        result = record["result"]["outcome"].replace("_", " ")
        if "approve_refund" in record["transactions"]:
            result = "held for merchant review, then approved"
        lines += [f"## {record['run_id']}", "", f"Order `{record['order_id']}` · {result}. [Order link]({WEB}{order})", ""]
        if "zero_claims_at_block" in record:
            lines += [f"Registered claims at block {record['zero_claims_at_block']:,} · 0.", ""]
        lines += [
            "| Transaction | Event | Block | tUSD8 moved | Gas used | Fee (tQDAY) |",
            "|---|---|---:|---:|---:|---:|",
        ]
        for action, receipt in record["transactions"].items():
            if receipt.get("log_index") is None:
                continue
            whole, fraction = divmod(receipt["fee_wei"], 10 ** 18)
            fee = f"{whole}.{fraction:018d}".rstrip("0").rstrip(".")
            lines.append(f"| [{action.replace('_', ' ')}]({receipt['tx_url']}) | `{receipt['event']}` | "
                         f"{receipt['block']:,} | {receipt['moved_tusd8']} | {receipt['gas_used']:,} | {fee} |")
        if record.get("settlement", {}).get("order_escrow_units") == 0:
            lines += ["", "Remaining order escrow after release · 0 tUSD8."]
        lines.append("")
    if SESSION_INDEX.is_file():
        session = json.loads(SESSION_INDEX.read_text())
        tx = session["transactions"]["extend_session"]
        expiry = datetime.fromtimestamp(session["expires_at"], timezone.utc).isoformat()
        lines += [
            "## Demo session extension", "",
            f"Epoch {session['previous_epoch'] + 1} expires at {expiry}. "
            f"The per-claim and UTC-day caps are 0.10 and 0.30 tUSD8. "
            f"[SessionGranted at block {tx['block']:,}]({tx['tx_url']})", "",
        ]
    temporary = REPORT.with_suffix(".tmp")
    temporary.write_text("\n".join(lines))
    temporary.replace(REPORT)


def utc_expiry(value):
    try:
        return int(datetime.strptime(value, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc).timestamp())
    except ValueError as error:
        raise argparse.ArgumentTypeError("use UTC YYYY-MM-DDTHH:MM:SSZ") from error


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("plan", "run", "approve", "settle", "checkout-open", "checkout", "extend-session", "report"))
    parser.add_argument("--run-id", type=demo.arg_run_id)
    parser.add_argument("--returned-sku", help="Demo inventory SKU, e.g. CERAMIC-MUG")
    parser.add_argument("--damage-evidence", choices=("documented", "missing"))
    parser.add_argument("--orders", type=int, choices=range(1, 4), default=1, help="New orders to budget in plan")
    parser.add_argument("--payment-link", help="The order link printed by checkout-open")
    parser.add_argument("--expires-at", type=utc_expiry, help="UTC timestamp for extend-session")
    for role in demo.ROLES:
        parser.add_argument(f"--{role}-account", default=demo.ROLES[role][0])
        parser.add_argument(f"--{role}-password-file", type=demo.arg_absolute_path)
    args = parser.parse_args()
    command = args.command
    if not args.run_id and command != "report":
        parser.error(f"{command} requires --run-id")
    intake = None
    if command == "run" or args.returned_sku is not None or args.damage_evidence is not None:
        if not args.returned_sku or not re.fullmatch(r"[A-Z0-9][A-Z0-9-]{0,23}", args.returned_sku):
            parser.error("--returned-sku must be a demo SKU (1–24 uppercase letters, digits or hyphens)")
        if not args.damage_evidence:
            parser.error("provide --damage-evidence")
        intake = {"ordered_sku": ORDERED_SKU, "returned_sku": args.returned_sku, "damage_evidence": args.damage_evidence}
    if command == "extend-session" and args.expires_at is None:
        parser.error("extend-session requires --expires-at")
    if command == "checkout" and not args.payment_link:
        parser.error("checkout requires the --payment-link printed by checkout-open")
    ledger = json.loads(DEPLOYMENT.read_text())["contract"]
    if command != "report":
        demo.check_chain(ledger)
    if command == "plan":
        print(json.dumps({**plan(ledger, args.orders), "run_id": args.run_id, "intake": intake}, indent=2))
        return

    with (demo.EVIDENCE / ".demo.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        records = json.loads(INDEX.read_text())
        if command == "report":
            write_report(records)
            print(REPORT)
            return
        if command == "extend-session" and SESSION_INDEX.is_file():
            session = json.loads(SESSION_INDEX.read_text())
            if session["run_id"] == args.run_id:
                demo.require(session["expires_at"] == args.expires_at, "This session run ID already has a different expiry.")
                print(session["transactions"]["extend_session"]["tx_url"])
                return
        existing = next((record for record in records if record["run_id"] == args.run_id), None)
        if existing:
            if command in ("run", "checkout-open", "checkout"):
                demo.require(existing.get("intake") == intake and bool(existing.get("checkout")) == (command != "run"),
                             "This run ID already belongs to another flow or intake.")
                if command == "checkout":
                    demo.require(args.payment_link == existing["payment_link"], "Payment link does not match this run.")
                print(existing.get("payment_link", existing["order_path"]))
                return
            if command == "approve":
                demo.require(existing["result"]["outcome"] == "held_for_merchant", "Expected a held return run.")
            demo.require(command != "extend-session", "Use a new run ID for the session extension.")
        elif command in ("approve", "settle"):
            raise demo.DemoError("No completed payment run with this ID. Finish recording it first.")

        if command == "checkout":
            path = demo.EVIDENCE / f".live-return-{args.run_id}.json"
            demo.require(path.is_file(), "Open the order with checkout-open before paying its link.")
        wallets = {}
        roles = {
            "run": tuple(demo.ROLES),
            "checkout": ("buyer", "agent"),
        }.get(command, ("merchant",))
        for role in roles:
            path = getattr(args, f"{role}_password_file")
            if not path:
                parser.error(f"{command} requires --{role}-password-file")
            wallet = ["--account", getattr(args, f"{role}_account"), "--password-file", path]
            demo.require(demo.cast("wallet", "address", *wallet).lower() == demo.ROLES[role][1].lower(),
                         f"Unexpected {role} account address.")
            wallets[role] = wallet

        if command == "extend-session":
            extend_session(ledger, args.run_id, wallets, args.expires_at)
            return
        if existing:
            intake = existing.get("intake")
        run = LiveReturn(ledger, args.run_id, intake, wallets, existing=existing,
                         checkout=command in ("checkout-open", "checkout") or bool(existing and existing.get("checkout")))
        if command == "approve":
            run.approve()
        elif command == "settle":
            run.settle()
        elif command == "checkout-open":
            run.open_order()
            print(run.data["payment_link"])
            return
        elif command == "checkout":
            demo.require(args.payment_link == run.data["payment_link"], "Payment link does not match this run.")
            creation = run.data["transactions"].get("create_order", {})
            demo.require(creation.get("log_index") is not None, "Confirm order creation with checkout-open first.")
            run.open_order()  # Recheck the existing receipt before the buyer signs.
            payment = run.pay()
            run.finish("paid_from_link", payment)
        else:
            print(json.dumps({key: run.data[key] for key in ("balance_block", "buyer_balance_units", "deposit_units",
                                                             "claim_units", "order_path")}, indent=2), flush=True)
            run.execute()
        # Preserve index order when adding approval or release receipts to an earlier run.
        updated = [run.data if record["run_id"] == args.run_id else record for record in records]
        demo.write_json(INDEX, updated if existing else [*updated, run.data])
        run.path.unlink(missing_ok=True)
        print(f"Recorded {command} for {args.run_id} in {INDEX}\n{run.data['order_path']}")


if __name__ == "__main__":
    try:
        main()
    except (demo.DemoError, OSError) as error:
        print(f"Live return: {error}", file=sys.stderr)
        sys.exit(1)
