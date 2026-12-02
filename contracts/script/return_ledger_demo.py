#!/usr/bin/env python3
"""Aevum Return Ledger operator CLI. Only the demo subcommand can broadcast."""
import argparse
import csv
import fcntl
import json
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path
from urllib.request import Request, urlopen

APP = Path(__file__).resolve().parents[2]
EVIDENCE = APP / "evidence"
RPC = "https://rpc-test.qday.info"
EXPLORER = "https://explorer-test.qday.info"
CHAIN = 44005
TOKEN = "0x456569838f1d43009A91ebA4263147Afd7233483"
ROLES = {
    "merchant": ("aevum-merchant", "0xA4E6E9f41BA2615Fd1C89348Bd8b86e93fAf301b"),
    "buyer": ("aevum-buyer", "0x40Cf227c97D54458DeA5864f367988261467763f"),
    "agent": ("aevum-agent", "0x92e7871810d210711578EFb1caC2b6aBb07eBe04"),
}
MERCHANT, BUYER, AGENT = (details[1] for details in ROLES.values())
DEPOSIT, AUTO, MANUAL = 1_200_000, 200_000, 150_000
PER_CLAIM, PER_DAY = 250_000, 300_000
NET = DEPOSIT - AUTO - MANUAL
RETURN_WINDOW = 300
PAY_WINDOW = 600
GAS_CAP = 350_000
DEMO_COUNTS = {"merchant": 5, "buyer": 0, "agent": 6}
UINT = "uint256"
EXECUTE = "executeRefund(bytes32,bytes32,uint256)"
PREVIEW = "previewRefund(bytes32,bytes32,uint256)"
REFUND = "RefundExecuted(bytes32,bytes32,address,address,uint256,uint256,uint256)"
REJECT = "RefundRejected(bytes32,bytes32,address,uint256,uint8)"
TRANSFER = "Transfer(address,address,uint256)"
ZERO_ADDRESS = "0x" + "0" * 40


class DemoError(Exception):
    pass


class RpcError(DemoError):
    def __init__(self, method, error):
        self.data = error.get("data")
        super().__init__(f"{method}: {error.get('message', 'RPC error')}")


def require(condition, message):
    if not condition:
        raise DemoError(message)


def rpc(method, *params):
    request = Request(
        RPC, json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}).encode(),
        {"Content-Type": "application/json", "User-Agent": "ReturnLedger/1.0"},
    )
    with urlopen(request, timeout=20) as response:
        payload = json.load(response)
    if "error" in payload:
        raise RpcError(method, payload["error"])
    return payload["result"]


def cast(*args):
    binary = shutil.which("cast") or Path.home() / ".foundry" / "bin" / "cast"
    try:
        result = subprocess.run([str(binary), *args], cwd=APP, capture_output=True, text=True, timeout=45)
    except subprocess.TimeoutExpired:
        raise DemoError(f"cast {args[0]} timed out.") from None
    require(result.returncode == 0, f"cast {args[0]} failed. Check Foundry and the selected account or arguments.")
    return result.stdout.strip()


def abi(signature, *args):
    return cast("calldata", signature, *map(str, args))


def keccak(value):
    return cast("keccak", value).lower()


def words(data):
    return [int(data[i:i + 64], 16) for i in range(2, len(data), 64)]


def address_word(address):
    return f"0x{int(address, 16):064x}"


def call(address, signature, *args, sender=None, block="latest"):
    request = {"to": address, "data": abi(signature, *args)}
    if sender:
        request["from"] = sender
    return words(rpc("eth_call", request, block))


def latest_block(tag="latest"):
    return rpc("eth_getBlockByNumber", tag, False)


def chain_time():
    return int(latest_block()["timestamp"], 16)


def gas_price():
    return int(rpc("eth_gasPrice"), 16)


def token_balance(address):
    return call(TOKEN, "balanceOf(address)", address)[0]


def native_balance(address):
    return int(rpc("eth_getBalance", address, "latest"), 16)


def creation_input():
    artifact = APP / "contracts" / "out" / "ReturnLedger.sol" / "ReturnLedger.json"
    require(artifact.is_file(), "Build the Foundry project first to get the deployment bytecode.")
    return json.loads(artifact.read_text())["bytecode"]["object"] + address_word(TOKEN)[2:]


def check_chain(ledger=None):
    require(int(rpc("eth_chainId"), 16) == CHAIN, "Expected Aevum testnet chain ID 44005.")
    require(call(TOKEN, "decimals()") == [6], "Expected 6-decimal tUSD8.")
    if ledger:
        require(call(ledger, "token()") == [int(TOKEN, 16)], "Expected a Return Ledger using tUSD8.")
        claim_page = call(ledger, "getClaimIds(bytes32,uint256)", "0x" + "0" * 64, 0)
        require(claim_page == [64, 0, 0], "Expected the Return Ledger claim index.")


def check_funds(ledger):
    price = gas_price()
    estimated_deployment = 0
    if not ledger:
        estimate = int(rpc("eth_estimateGas", {"from": MERCHANT, "data": creation_input()}), 16)
        # A buffer covers Forge's deployment gas-estimate multiplier.
        estimated_deployment = estimate * 2
    balances = {}
    for role, (name, address) in ROLES.items():
        balance = native_balance(address)
        budget = DEMO_COUNTS[role] * GAS_CAP
        if role == "merchant":
            budget += estimated_deployment
        balances[role] = {
            "account": name, "address": address, "tqday_wei": balance,
            "demo_plus_deployment_budget_wei": budget * price,
        }
    available = token_balance(BUYER)
    report = {"chain_id": CHAIN, "gas_price_wei": price, "roles": balances, "buyer_tusd8_units": available}
    print(json.dumps(report, indent=2), flush=True)
    require(available >= DEPOSIT, "Buyer needs 1.20 tUSD8.")
    for role, balance in balances.items():
        require(balance["tqday_wei"] >= balance["demo_plus_deployment_budget_wei"], f"Insufficient {role} gas.")
    return report


def write_json(path, data):
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(data, indent=2) + "\n")
    temporary.replace(path)


def receipt_fields(receipt):
    gas = int(receipt["gasUsed"], 16)
    price = int(receipt["effectiveGasPrice"], 16)
    return {
        "block": int(receipt["blockNumber"], 16), "block_hash": receipt["blockHash"],
        "gas_used": gas, "gas_price_wei": price, "fee_wei": gas * price,
        "receipt_status": int(receipt["status"], 16),
    }


def record_deployment(tx_hash):
    check_chain()
    receipt = rpc("eth_getTransactionReceipt", tx_hash)
    require(receipt and receipt["contractAddress"] and int(receipt["status"], 16) == 1, "Deployment receipt missing or failed.")
    tx = rpc("eth_getTransactionByHash", tx_hash)
    require(tx["from"].lower() == MERCHANT.lower(), "Unexpected deployment sender.")
    require(tx["input"].lower() == creation_input().lower(), "Deployment bytecode differs from the local artifact.")
    ledger = receipt["contractAddress"]
    check_chain(ledger)
    commit = subprocess.check_output(["git", "-C", str(APP), "rev-parse", "HEAD"], text=True).strip()
    tracked = subprocess.check_output(
        ["git", "-C", str(APP), "status", "--porcelain", "--", str(APP / "contracts")], text=True,
    ).strip()
    require(not tracked, "Commit the deployed contract sources before recording the exact source commit.")
    data = {
        "chain_id": CHAIN, "token": TOKEN, "contract": ledger, "deployer": MERCHANT, "source_commit": commit,
        "tx_hash": tx_hash, "tx_url": f"{EXPLORER}/tx/{tx_hash}",
        "contract_url": f"{EXPLORER}/address/{ledger}?tab=contract", **receipt_fields(receipt),
    }
    EVIDENCE.mkdir(exist_ok=True)
    path = EVIDENCE / f"deployment-{ledger.lower()}.json"
    write_json(path, data)
    print(path)
    print(json.dumps(data, indent=2))


def typed_signature(wallet, name, version, verifying_contract, primary, fields):
    # These typed messages are public order data. Signature material stays in memory until submission.
    domain_fields = [("name", "string"), ("version", "string"), ("chainId", UINT), ("verifyingContract", "address")]
    types = {
        "EIP712Domain": [{"name": key, "type": kind} for key, kind in domain_fields],
        primary: [{"name": key, "type": kind} for key, kind, _ in fields],
    }
    payload = {
        "types": types, "primaryType": primary,
        "domain": {"name": name, "version": version, "chainId": CHAIN, "verifyingContract": verifying_contract},
        "message": {key: value for key, _, value in fields},
    }
    signature = cast("wallet", "sign", "--data", json.dumps(payload), *wallet)
    require(re.fullmatch(r"0x[0-9a-fA-F]{130}", signature), "Unexpected EIP-712 signature format.")
    return signature


def pay_data(wallet, ledger, order, pay_before, amount=DEPOSIT):
    nonce = "0x" + "".join(f"{word:064x}" for word in call(ledger, "authorizationNonce(bytes32,address)", order, BUYER))
    sig = typed_signature(wallet, "tUSD8", "2", TOKEN, "ReceiveWithAuthorization", [
        ("from", "address", BUYER), ("to", "address", ledger), ("value", UINT, amount),
        ("validAfter", UINT, 0), ("validBefore", UINT, pay_before), ("nonce", "bytes32", nonce),
    ])
    r, s, v = "0x" + sig[2:66], "0x" + sig[66:130], int(sig[130:132], 16)
    return abi(
        "payWithAuthorization(bytes32,address,address,(uint256,uint256,uint8,bytes32,bytes32))",
        order, BUYER, BUYER, f"(0,{pay_before},{v},{r},{s})",
    )


def claim_data(wallet, ledger, order, claim, amount, valid_before):
    sig = typed_signature(wallet, "Return Ledger", "3", ledger, "RefundClaim", [
        ("orderId", "bytes32", order), ("claimId", "bytes32", claim), ("amount", UINT, amount),
        ("refundRecipient", "address", BUYER), ("validBefore", UINT, valid_before),
    ])
    return abi("requestRefundWithSignature(bytes32,bytes32,uint256,uint256,bytes)", order, claim, amount, valid_before, sig)


def matched_log(logs, emitter, signature, indexed, data=None):
    topics = [keccak(signature), *indexed]
    matches = [
        log for log in logs if log["address"].lower() == emitter.lower()
        and [topic.lower() for topic in log["topics"]] == topics
        and (data is None or words(log["data"]) == data)
    ]
    require(len(matches) == 1, f"Expected exactly one {signature.split('(')[0]} log.")
    return matches[0]


class Run:
    def __init__(self, ledger, run_id, wallets):
        self.ledger, self.wallets = ledger, wallets
        self.path = EVIDENCE / f"demo-{run_id}.json"
        self.csv_path = self.path.with_suffix(".csv")
        self.claim_a = keccak("return-ledger-demo/refund-1")
        self.claim_b = keccak("return-ledger-demo/refund-2")
        if self.path.is_file():
            self.data = json.loads(self.path.read_text())
            require(self.data["contract"] == ledger, "This run ID belongs to a different deployment.")
        else:
            require(call(ledger, "getDailySpent(address)", MERCHANT) == [0], "Merchant already used its UTC-day budget on this deployment.")
            now = chain_time()
            require(86_400 - now % 86_400 > PAY_WINDOW + RETURN_WINDOW, "Start after UTC midnight to keep the daily denial deterministic.")
            report = check_funds(ledger)
            ref = keccak(f"return-ledger-demo/order/{run_id}")
            order = f"0x{call(ledger, 'orderIdFor(address,bytes32)', MERCHANT, ref)[0]:064x}"
            require(call(ledger, "getOrder(bytes32)", order)[0] == 0, "Order already exists. Reuse the original evidence file.")
            self.data = {
                "run_id": run_id, "chain_id": CHAIN, "contract": ledger, "token": TOKEN,
                "order_ref": ref, "order_id": order, "order_path": f"/order/{order}",
                "claim_ids": [self.claim_a, self.claim_b], "pay_before": now + PAY_WINDOW,
                "return_window_seconds": RETURN_WINDOW, "preflight": report, "transactions": {},
            }
            self.save()

    def save(self):
        write_json(self.path, self.data)
        columns = [
            "chain_id", "contract", "token", "order_id", "action", "event", "decision", "moved_tusd8",
            "from", "tx_hash", "tx_url", "block", "log_index", "gas_used", "gas_price_wei", "fee_wei",
            "submitted_to_receipt_seconds", "snapshot_path",
        ]
        temporary = self.csv_path.with_suffix(".csv.tmp")
        with temporary.open("w", newline="") as file:
            writer = csv.DictWriter(file, fieldnames=columns, extrasaction="ignore")
            writer.writeheader()
            for action, entry in self.data["transactions"].items():
                if entry.get("log_index") is not None:
                    writer.writerow({**self.data, **entry, "action": action})
        temporary.replace(self.csv_path)

    def step(
        self, name, role, make_data, event, indexed, event_data=None, transfer=None,
        decision=None, precheck=None, verify_outcome=None,
    ):
        transactions = self.data["transactions"]
        entry = transactions.get(name)
        sender = ROLES[role][1]
        if entry and entry.get("log_index") is not None:
            receipt = rpc("eth_getTransactionReceipt", entry["tx_hash"])
            require(receipt and receipt["blockHash"] == entry["block_hash"], f"{name} receipt changed. Inspect {entry['tx_url']}.")
            return entry

        receipt = rpc("eth_getTransactionReceipt", entry["tx_hash"]) if entry else None
        pending = rpc("eth_getTransactionByHash", entry["tx_hash"]) if entry and not receipt else None
        if not receipt and not pending:
            if not entry and precheck:
                precheck()
            data = make_data()
            nonce = int(rpc("eth_getTransactionCount", sender, "pending"), 16)
            if entry:
                require(nonce == entry["nonce"], f"{name} nonce was consumed. Inspect {entry['tx_url']}.")
                gas, price = entry["gas_limit"], entry["gas_price_wei"]
            else:
                price = gas_price()
                estimate = int(rpc("eth_estimateGas", {"from": sender, "to": self.ledger, "data": data}), 16)
                gas = (estimate * 12 + 9) // 10
                require(gas <= GAS_CAP, f"{name} exceeded the preflight gas limit.")
            require(native_balance(sender) >= gas * price, f"Insufficient gas for {name}.")
            raw = cast(
                "mktx", self.ledger, data, "--chain", str(CHAIN), "--rpc-url", RPC, "--legacy",
                "--from", sender, "--gas-limit", str(gas), "--gas-price", str(price), "--nonce", str(nonce),
                *self.wallets[role],
            )
            tx_hash = keccak(raw)
            if entry:
                require(tx_hash == entry["tx_hash"], f"Cannot reconstruct {name} with the same hash.")
            else:
                entry = {
                    "from": sender, "nonce": nonce, "gas_limit": gas, "gas_price_wei": price,
                    "tx_hash": tx_hash, "tx_url": f"{EXPLORER}/tx/{tx_hash}", "submitted_at_unix": time.time(),
                }
                transactions[name] = entry
                self.save()
                print(f"{name}: {entry['tx_url']}", flush=True)
            try:
                require(rpc("eth_sendRawTransaction", raw).lower() == tx_hash, f"Unexpected RPC hash for {name}.")
            except RpcError:
                if not rpc("eth_getTransactionByHash", tx_hash) and not rpc("eth_getTransactionReceipt", tx_hash):
                    raise DemoError(f"{name} was not confirmed by the write endpoint. Re-run the same run ID to recover {tx_hash}.") from None

        deadline = time.monotonic() + 120
        while not receipt and time.monotonic() < deadline:
            receipt = rpc("eth_getTransactionReceipt", entry["tx_hash"])
            if not receipt:
                time.sleep(2)
        require(receipt, f"Receipt timeout for {name}. Re-run the same run ID to resume.")
        entry.update(receipt_fields(receipt))
        self.save()
        require(entry["receipt_status"] == 1, f"{name} reverted. Inspect {entry['tx_url']}.")
        require(receipt["from"].lower() == sender.lower() and receipt["to"].lower() == self.ledger, f"{name}: unexpected receipt sender or target.")
        if verify_outcome:
            event, event_data, transfer, decision = verify_outcome(receipt["logs"])
        log = matched_log(receipt["logs"], self.ledger, event, indexed, event_data)
        transfer_topic = keccak(TRANSFER)
        token_logs = [
            item for item in receipt["logs"]
            if item["address"].lower() == TOKEN.lower() and item["topics"][:1] == [transfer_topic]
        ]
        moved = 0
        if transfer:
            payer, recipient, moved = transfer
            matched_log(token_logs, TOKEN, TRANSFER, [address_word(payer), address_word(recipient)], [moved])
        require(len(token_logs) == int(bool(transfer)), f"{name}: unexpected tUSD8 transfer count.")
        entry.update({
            "event": event.split("(")[0], "decision": decision,
            "log_index": int(log["logIndex"], 16), "moved_tusd8": f"{moved // 1_000_000}.{moved % 1_000_000:06d}",
            "submitted_to_receipt_seconds": round(time.time() - entry["submitted_at_unix"], 2),
            "snapshot_path": f"{self.data['order_path']}?block={entry['block']}",
        })
        self.save()
        print(f"  block {entry['block']} · log {entry['log_index']} · {entry['gas_used']} gas · {entry['snapshot_path']}", flush=True)
        return entry

    def execute(self):
        ledger, order, claim_a, claim_b = self.ledger, self.data["order_id"], self.claim_a, self.claim_b
        pay_before = self.data["pay_before"]
        merchant_topic, buyer_topic, agent_topic = map(address_word, (MERCHANT, BUYER, AGENT))
        existing_grant = self.data["transactions"].get("grant_policy")
        if "session_epoch" not in self.data:
            session = call(ledger, "getSession(address)", MERCHANT)
            self.data["session_epoch"] = session[1] + 1
            self.save()
        epoch = self.data["session_epoch"]
        epoch_topic = address_word(hex(epoch))
        expires = pay_before + RETURN_WINDOW + 60

        self.step("create_order", "merchant",
                  lambda: abi("createOrder(bytes32,uint256,uint256,uint256)", self.data["order_ref"], DEPOSIT, pay_before, RETURN_WINDOW),
                  "OrderCreated(bytes32,address,uint256,uint256,uint256)", [order, merchant_topic],
                  [DEPOSIT, pay_before, RETURN_WINDOW])
        if not existing_grant:
            current_session = call(ledger, "getSession(address)", MERCHANT)
            require(current_session[1] + 1 == epoch, "Merchant policy changed during setup.")
        self.step("grant_policy", "merchant", lambda: abi("grantSession(address,uint256,uint256,uint256)", AGENT, PER_CLAIM, PER_DAY, expires),
                  "SessionGranted(address,address,uint256,uint256,uint256,uint256)", [merchant_topic, agent_topic, epoch_topic],
                  [PER_CLAIM, PER_DAY, expires])

        deposit = self.step("01_deposit", "agent", lambda: pay_data(self.wallets["buyer"], ledger, order, pay_before),
                            "Paid(bytes32,address,address,uint256,uint256)", [order, buyer_topic, buyer_topic],
                            transfer=(BUYER, ledger, DEPOSIT))
        payment_block = latest_block(hex(deposit["block"]))
        returns_until = int(payment_block["timestamp"], 16) + RETURN_WINDOW
        require(call(ledger, "getOrder(bytes32)", order)[6] == returns_until, "Unexpected return window.")
        self.data["returns_until_unix"] = returns_until
        self.save()

        def request(name, claim, amount):
            self.step(name, "agent", lambda: claim_data(self.wallets["buyer"], ledger, order, claim, amount, returns_until),
                      "RefundRequested(bytes32,bytes32,address,uint256)", [order, claim, buyer_topic], [amount])

        def expect_preview(claim, expected):
            result = call(ledger, PREVIEW, order, claim, epoch, sender=AGENT)
            require(result == [expected], f"Expected policy decision {expected}, got {result}.")

        request("register_auto_claim", claim_a, AUTO)
        self.step("02_auto_refund", "agent", lambda: abi(EXECUTE, order, claim_a, epoch), REFUND,
                  [order, claim_a, agent_topic], [int(BUYER, 16), AUTO, AUTO, epoch],
                  (ledger, BUYER, AUTO), "Executed", precheck=lambda: expect_preview(claim_a, 0))
        request("register_manual_claim", claim_b, MANUAL)
        self.step("03_daily_limit_denial", "agent", lambda: abi(EXECUTE, order, claim_b, epoch), REJECT,
                  [order, claim_b, agent_topic], [epoch, 5], decision="DailyLimit", precheck=lambda: expect_preview(claim_b, 5))
        self.step("04_duplicate_denial", "agent", lambda: abi(EXECUTE, order, claim_a, epoch), REJECT,
                  [order, claim_a, agent_topic], [epoch, 2], decision="AlreadyRefunded", precheck=lambda: expect_preview(claim_a, 2))
        self.step("05_manual_refund", "merchant", lambda: abi("approveRefund(bytes32,bytes32)", order, claim_b), REFUND,
                  [order, claim_b, merchant_topic], [int(BUYER, 16), MANUAL, AUTO + MANUAL, 0], (ledger, BUYER, MANUAL))
        revoke = self.step("06_revoke_policy", "merchant", lambda: abi("revokeSession()"),
                           "SessionRevoked(address,address,uint256)", [merchant_topic, agent_topic, epoch_topic], [])
        try:
            call(ledger, PREVIEW, order, claim_a, epoch, sender=AGENT, block=hex(revoke["block"]))
        except RpcError as error:
            selector = keccak("InactiveSession()")[:10]
            require(error.data == selector, f"Unexpected post-revocation error: {error}.")
            self.data["post_revocation_view"] = {"result": "InactiveSession", "selector": selector, "block": revoke["block"]}
            self.save()
        else:
            raise DemoError("Expected InactiveSession after revocation.")

        if chain_time() < returns_until:
            print(f"Waiting for a chain block at return deadline {returns_until}.", flush=True)
            deadline = time.monotonic() + RETURN_WINDOW + 120
            while chain_time() < returns_until:
                require(time.monotonic() < deadline, "Return window still open. Re-run the same run ID to resume.")
                time.sleep(3)
        settlement = self.step("07_settlement", "merchant", lambda: abi("release(bytes32)", order),
                               "Released(bytes32,address,uint256)", [order, merchant_topic], [NET], (ledger, MERCHANT, NET))
        settled = call(ledger, "getOrder(bytes32)", order, block=hex(settlement["block"]))
        require(settled[7:] == [AUTO + MANUAL, 1], "Final order state did not reconcile.")
        self.data["settled"] = {"deposited_units": DEPOSIT, "refunded_units": AUTO + MANUAL, "released_units": NET, "order_escrow_units": 0}
        try:
            finalized = latest_block("finalized")
        except RpcError:
            finalized = None
        self.data["finality_check"] = {
            "last_block_observed": int(finalized["number"], 16) if finalized else None,
            "settlement_finalized": int(finalized["number"], 16) >= settlement["block"] if finalized else None,
        }
        self.save()
        print(f"Evidence: {self.path} and {self.csv_path}")


def arg_address(value):
    if not re.fullmatch(r"0x[0-9a-fA-F]{40}", value):
        raise argparse.ArgumentTypeError("expected a 20-byte address")
    return value.lower()


def arg_hash(value):
    if not re.fullmatch(r"0x[0-9a-fA-F]{64}", value):
        raise argparse.ArgumentTypeError("expected a 32-byte transaction hash")
    return value.lower()


def arg_run_id(value):
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,47}", value):
        raise argparse.ArgumentTypeError("use 1–48 lowercase letters, digits, and hyphens")
    return value


def arg_absolute_path(value):
    if not Path(value).is_absolute():
        raise argparse.ArgumentTypeError("expected an absolute path")
    return value


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    check = commands.add_parser("check", help="read-only preflight for deployment and/or one demo")
    check.add_argument("--ledger", type=arg_address)
    record = commands.add_parser("record-deployment", help="read-only capture of a mined Forge deployment")
    record.add_argument("--tx", required=True, type=arg_hash)
    demo = commands.add_parser("demo", help="broadcast the full demo or resume an existing run")
    demo.add_argument("--ledger", required=True, type=arg_address)
    demo.add_argument("--run-id", required=True, type=arg_run_id)
    for role in ROLES:
        demo.add_argument(f"--{role}-password-file", required=True, type=arg_absolute_path)
    args = parser.parse_args()

    if args.command == "check":
        check_chain(args.ledger)
        check_funds(args.ledger)
        return
    if args.command == "record-deployment":
        record_deployment(args.tx)
        return

    check_chain(args.ledger)
    EVIDENCE.mkdir(exist_ok=True)
    with (EVIDENCE / ".demo.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        wallets = {}
        for role, (name, address) in ROLES.items():
            wallet = ["--account", name, "--password-file", getattr(args, f"{role}_password_file")]
            require(cast("wallet", "address", *wallet).lower() == address.lower(), f"Unexpected {role} account address.")
            wallets[role] = wallet
        Run(args.ledger, args.run_id, wallets).execute()


if __name__ == "__main__":
    try:
        main()
    except (DemoError, OSError) as error:
        print(f"Return Ledger: {error}", file=sys.stderr)
        sys.exit(1)
