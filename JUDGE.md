# Judge guide · Return Ledger

On Aevum Testnet, a buyer signs a tUSD8 deposit and two refund claims. The merchant authorizes an agent to settle claims within per-claim and daily limits. The contract holds the order balance through the return window and releases the remainder to the merchant.

## Open the testnet order

In the web app, select **Open on-chain order** or append the path below to the app URL. The page reads Aevum state without a wallet. The latest receipt shows **1.20 tUSD8 deposited, 0.35 refunded, 0.85 settled, and 0 in escrow**.

```text
/order/0x223524b27806b15922c9fb2b39990f6ed9d9efc8fd495708212a03be8d7e1fc7
```

Open **Snapshot** beside a transaction to inspect the order at its included block. To see the allowed decision before execution, open the same order with `?block=4669465`. The historical view evaluates contract policy, claims and UTC-day usage at one block. An eligible refund still requires a successful token transfer.

- **Network and deployment** · Aevum Testnet (44005), ReturnLedger `0x39da16012651C453b34703A416053F03Cfd9F472`, block 4,669,424, 2,004,090 gas. The deployment commit is `8fd047de25e229e234ab74181c6b81c902e369d2`. [Verified contract](https://explorer-test.qday.info/address/0x39da16012651c453b34703a416053f03cfd9f472?tab=contract) · [Deployment tx](https://explorer-test.qday.info/tx/0x0cad0ac2228e0f66d805752e416eb3cec009929d001c6acbb690cdd01dfc1661) · [Deployment receipt](./evidence/deployment-0x39da16012651c453b34703a416053f03cfd9f472.json)
- **Source verification** · Blockscout reported `is_verified: true` and `is_fully_verified: true` on 2026-12-02 at 08:09:46 UTC. The returned ReturnLedger source matched the file in the deployment commit byte for byte. Compiler `v0.8.24+commit.e11b9ed9`, Shanghai. [Blockscout API](https://explorer-test.qday.info/api/v2/smart-contracts/0x39da16012651c453b34703a416053f03cfd9f472) · [Verification record](./evidence/verification-live-20261202-a.json)

## Live run `live-20261202-a`

| Explorer transaction | Contract event or decision | tUSD8 moved | Gas used | To receipt (s) | Included block | Log index |
|---|---|---:|---:|---:|---:|---:|
| [Deposit](https://explorer-test.qday.info/tx/0x28cf26316b0454d1c7b6f6d4777ac3c819465104ba97acac7646a65980512463) | `Paid` | 1.20 | 191,377 | 2.87 | 4,669,460 | 2 |
| [Automatic refund](https://explorer-test.qday.info/tx/0x3f6df0026761bb476bc8b8d49379e7329487ed1e8b3c4bd2f97e6536ee84ddae) | `RefundExecuted` · agent | 0.20 | 172,338 | 3.05 | 4,669,469 | 1 |
| [Daily cap denial](https://explorer-test.qday.info/tx/0x8e4fd5445ee7711b97b447f569880ee7605a8869aafe6bc7ed3afdb4a8db7d39) | `RefundRejected(DailyLimit)` | 0.00 | 63,598 | 2.98 | 4,669,478 | 0 |
| [Duplicate denial](https://explorer-test.qday.info/tx/0xb34cf468c967b9f652a0426de8a9aa3a85d5dfe6efd280cef0b4e2f4f28c3126) | `RefundRejected(AlreadyRefunded)` | 0.00 | 54,468 | 2.97 | 4,669,483 | 0 |
| [Merchant approval](https://explorer-test.qday.info/tx/0xd6e4b319062587e9a7dd096a05e83de7bdee8b160525f03899a6342782ae2b9a) | `RefundExecuted` · merchant | 0.15 | 96,166 | 3.07 | 4,669,487 | 1 |
| [Revoke session](https://explorer-test.qday.info/tx/0xe4ae6a6c81770f2a09e0d69039e3656262c14540a8158257b2ad47f226206441) | `SessionRevoked` | 0.00 | 49,870 | 2.76 | 4,669,491 | 0 |
| [Settlement](https://explorer-test.qday.info/tx/0x8c0b43a28b9c18b4d5cc0230c3d69f8abe2163a6de85ca0929333957195deaf4) | `Released` | 0.85 | 98,477 | 2.82 | 4,669,759 | 1 |

The duration is operator submission to observed receipt. The seven actions used 726,294 gas and all 11 run transactions used 1,183,867 gas (0.001183867 tQDAY at 1 gwei), with four setup transactions for order creation, policy grant and registration of the two signed claims. The buyer sent no transactions and paid zero gas. The two denials are successful transactions with audit events and zero tUSD8 transfer logs. After revocation, the policy read returned `InactiveSession` at block 4,669,491.

All 11 run receipts and the deployment receipt matched the Aevum RPC on recheck. At 08:09:46 UTC the node's `finalized` block was **4,664,830**, below the settlement block **4,669,759**. The table records successful receipt inclusion. Node finality for settlement was pending at that observation. [Finalized block observed](https://explorer-test.qday.info/block/4664830) · [Run journal](./evidence/demo-live-20261202-a.json) · [CSV with all 11 receipts and snapshot paths](./evidence/demo-live-20261202-a.csv)

## Operating costs

Compare a merchant wallet that directly transfers tUSD8 refunds with one that delegates eligible refunds. In this table, **N** is the number of partial refunds that pass policy and **M** is the number approved manually. This comparison covers refund operations. Order creation, deposit, revocation and settlement are separate ledger transactions in the demo evidence.

| Operation | Direct merchant transfers | Return Ledger |
|---|---|---|
| Grant one policy | No policy transaction | 1 merchant transaction and signature per grant |
| Process N eligible partial refunds | N merchant transactions and signatures | N buyer typed signatures and 2N agent transactions for registration and execution |
| Process M refunds manually | M merchant transactions and signatures | M buyer typed signatures, M agent registrations and M merchant approvals |
| Measure fees | Sum each tUSD8 transfer receipt's gas used × effective gas price | Sum the corresponding policy, registration, execution or approval rows in the demo CSV. Include denial and revocation rows when measuring those controls. |
| Working capital | Merchant must keep funds available to honor refunds | The unrefunded order balance stays in escrow through the return window |

The Aevum run used 138,540 gas to grant policy, 94,031–111,131 gas per signed claim registration and 172,338 gas for the automatic refund. At 1 gwei, the first eligible claim cost 0.000283469 tQDAY for registration and execution, with a separate 0.000138540 tQDAY policy grant. Direct transfers in the comparison are a workflow baseline. The filmable example ties up 1.20 tUSD8 initially, falling to 0.85 tUSD8 after both refunds. For a deployed merchant, a simple funding-cost approximation is average daily sales × return-window days × annual funding rate ÷ 365, per day, before adjusting for refunds.

NRF and Happy Returns estimated that 19.3% of online sales would be returned in 2025. This is retail context. Adoption and willingness to fund escrow among stablecoin merchants remain hypotheses. [NRF 2025 Retail Returns Landscape](https://nrf.com/research/2025-retail-returns-landscape)

The merchant can manually approve registered claims up to the order's available balance. The contract relies on an upstream return verification process and token availability. A relayer can delay a signed claim. The buyer can submit a direct claim using tQDAY before the return window closes.
