# Return Ledger evidence

The operator CLI writes public Aevum results here. See [the judge guide](../JUDGE.md) for the expected receipts and how to read the on-chain decisions.

| File | Contents |
|---|---|
| `deployment-<address>.json` | Deployment transaction, block, explorer contract page, gas and exact source commit. |
| `demo-<run-id>.json` | Run journal, including the order URL, balances before the run, all 11 transaction hashes, the revoked-session read, final accounting and the node's finality check. |
| `demo-<run-id>.csv` | Validated receipts with event, decision, tUSD8 moved, block, log index, gas, receipt latency and Explorer/snapshot links. |

The JSON journal records the transaction hash before broadcast. Resume an interrupted demo with the same run ID and journal. A hash in that journal may still be pending or unconfirmed. CSV rows require a successful receipt with the exact expected event and token transfer count.
