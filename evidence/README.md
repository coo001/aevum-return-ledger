# Return Ledger evidence

The operator CLI writes public Aevum results here. See [the judge guide](../JUDGE.md) for the observed receipts and how to read the on-chain decisions.

| File | Contents |
|---|---|
| `deployment-<address>.json` | Deployment transaction, block, explorer contract page, gas and exact source commit. |
| `demo-<run-id>.json` | Run journal, including the order URL, balances before the run, all 11 transaction hashes, the revoked-session read, final accounting and the node's finality check. |
| `live-returns.json` | Completed operator runs with intake, outcome, order link and validated receipts. The web app bundles this index. |
| `demo-<run-id>.csv` | Validated receipts with event, decision, tUSD8 moved, block, log index, gas, receipt latency and Explorer/snapshot links. |

The JSON journal records the transaction hash before broadcast. Resume an interrupted demo with the same run ID and journal. A hash in that journal may still be pending or unconfirmed. CSV rows require a successful receipt with the exact expected event and token transfer count.

## Aevum testnet run `live-20261202-a`

- [Deployment receipt and source commit](deployment-0x39da16012651c453b34703a416053f03cfd9f472.json)
- [Run journal](demo-live-20261202-a.json) and [complete receipt CSV](demo-live-20261202-a.csv)
- [Read-only verification record](verification-live-20261202-a.json) with full source verification, receipt recheck and observed RPC finality

CSV durations run from local submission to receipt observation. Blocks in the CSV are receipt inclusion blocks. The verification record separately gives the node's `finalized` height and the time of that query.

For a new live return, keep the local journal until completion. Commit the completed index for the app deployment. The journal and index do not store any wallet material.
