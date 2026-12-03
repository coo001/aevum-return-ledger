#!/usr/bin/env python3
"""Rewrite the README order summary and path cost tables from evidence/live-returns.json.

Reads local files only. usage: python3 script/readme_tables.py [--check]
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP = "https://aevum-return-ledger.vercel.app"
PATHS = {
    "auto": ("Automatic refund", "execute_refund", "Automatic refund"),
    "hold": ("Held, then merchant-approved", "approve_refund", "Merchant approval"),
    "reject": ("Rejected at intake, no claim", "release", "Full settlement"),
    None: ("Payment link, no return", "deposit", "Link payment"),
}
# The session grant is a merchant-wide policy transaction, so it is reported apart from per-order cost.
PER_ORDER = ("create_order", "deposit", "register_claim", "execute_refund", "approve_refund", "release")
LABELS = {"create_order": "create", "deposit": "deposit", "register_claim": "claim", "execute_refund": "refund",
          "approve_refund": "approval", "release": "release"}


def units(value):
    return f"{value / 1_000_000:.2f}"


def fee(wei):
    return f"{wei / 10**18:.9f}"


def tables(records):
    orders = ["| Path | Receipt | Key transaction | Refunded | Settled to merchant | Escrow |",
              "|---|---|---|---:|---:|---:|"]
    costs = ["| Path | Per-order transactions | Gas used | Fee (tQDAY) | Return window |",
             "|---|---|---:|---:|---:|"]
    grants = []
    for record in records:
        label, key, key_label = PATHS[(record.get("decision") or {}).get("route")]
        txs = record["transactions"]
        done = record.get("settlement")
        done = done if done and "block" in done else None
        refunded, settled, escrow = (
            (units(done["refunded_units"]), units(done["released_units"]), units(done["order_escrow_units"]))
            if done else ("0.00", "pending", units(record["deposit_units"])))
        orders.append(f"| {label} | [`{record['run_id']}`]({APP}{record['order_path']}) | "
                      f"[{key_label}, block {txs[key]['block']:,}]({txs[key]['tx_url']}) | "
                      f"{refunded} | {settled} | {escrow} |")
        steps = [name for name in PER_ORDER if name in txs]
        names = " + ".join(LABELS[name] for name in steps) + ("" if done else " (release pending)")
        costs.append(f"| {label} | {len(steps)} · {names} | {sum(txs[n]['gas_used'] for n in steps):,} | "
                     f"{fee(sum(txs[n]['fee_wei'] for n in steps))} | "
                     f"{record['return_window_seconds'] // 60} min |")
        if "grant_session" in txs:
            grants.append(txs["grant_session"])
    return {"orders": "\n".join(orders), "costs": "\n".join(costs)}, grants


def main():
    records = json.loads((ROOT / "evidence/live-returns.json").read_text())
    blocks, _ = tables(records)
    readme = ROOT / "README.md"
    text = updated = readme.read_text()
    for name, body in blocks.items():
        pattern = re.compile(rf"(<!-- {name}:start -->\n).*?(<!-- {name}:end -->)", re.S)
        assert pattern.search(updated), f"README is missing the {name} markers"
        updated = pattern.sub(lambda match: match.group(1) + body + "\n" + match.group(2), updated)
    if "--check" in sys.argv:
        sys.exit(0 if updated == text else "README tables differ from evidence/live-returns.json")
    readme.write_text(updated)
    print("\n\n".join(blocks.values()))


if __name__ == "__main__":
    main()
