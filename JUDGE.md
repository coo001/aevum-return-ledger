# Judge guide · Return Ledger

On Aevum Testnet, a buyer signs a tUSD8 deposit and two item refund claims. The merchant lets an agent settle claims within a per-claim cap and a shared daily cap. The contract holds funds and releases the remainder to the merchant after the return window.

Open `/order/live` and enter the order ID from `demo-<run-id>.json`. Follow the block snapshot paths in the CSV to inspect the decisions at each step in the demo. The order page reads policy, UTC-day spend and registered claims from Aevum. The preview uses the public session address, order and claim at a single block. A permitted refund still requires a successful token transfer.

| Action | What to check | tUSD8 moved |
|---|---|---:|
| Deposit | `Paid` and an exact tUSD8 transfer from buyer to escrow | 1.20 |
| Automatic refund | Agent `RefundExecuted` and spend of 0.20 out of 0.30 | 0.20 |
| Daily cap denial | `RefundRejected(DailyLimit)` on the 0.15 claim | 0 |
| Duplicate denial | `RefundRejected(AlreadyRefunded)` on the first claim | 0 |
| Manual approval | Merchant `RefundExecuted` on the second claim | 0.15 |
| Revocation | `SessionRevoked` and `InactiveSession` from a subsequent read at that block | 0 |
| Settlement | `Released` after the return deadline. Refunded 0.35, settled 0.85, order escrow 0 | 0.85 |

Four supporting transactions create the order, grant the policy and register both signed claims. The buyer submits no transactions and pays no gas. The two denials are successful audit transactions. Their receipts contain zero tUSD8 transfer logs. The [evidence directory](./evidence/README.md) describes the files populated by the Aevum run. The sample receipt on the home page uses synthetic data.

## Operating costs

Compare a merchant wallet that directly transfers tUSD8 refunds with one that delegates eligible refunds. In this table, **N** is the number of partial refunds that pass policy and **M** is the number approved manually. This comparison covers refund operations. Order creation, deposit, revocation and settlement are separate ledger transactions in the demo evidence.

| Operation | Direct merchant transfers | Return Ledger |
|---|---|---|
| Grant one policy | No policy transaction | 1 merchant transaction and signature per grant |
| Process N eligible partial refunds | N merchant transactions and signatures | N buyer typed signatures and 2N agent transactions for registration and execution |
| Process M refunds manually | M merchant transactions and signatures | M buyer typed signatures, M agent registrations and M merchant approvals |
| Measure fees | Sum each tUSD8 transfer receipt's gas used × effective gas price | Sum the corresponding policy, registration, execution or approval rows in the demo CSV. Include denial and revocation rows when measuring those controls. |
| Working capital | Merchant must keep funds available to honor refunds | The unrefunded order balance stays in escrow through the return window |

As a reference for the implementation, the local Shanghai rehearsal with MockUSD8 used 138,528 gas to grant policy, 94,019–111,131 gas per signed claim registration and 161,489 gas for the first automatic refund. These are local measurements. Use the Aevum CSV for actual chain gas and effective price. The filmable example ties up 1.20 tUSD8 initially, falling to 0.85 tUSD8 after both refunds. For a deployed merchant, a simple funding-cost approximation is average daily sales × return-window days × annual funding rate ÷ 365, per day, before adjusting for refunds.

NRF and Happy Returns estimated that 19.3% of online sales would be returned in 2025. This is retail context. Adoption and willingness to fund escrow among stablecoin merchants remain hypotheses. [NRF 2025 Retail Returns Landscape](https://nrf.com/research/2025-retail-returns-landscape)

The merchant can manually approve registered claims up to the order's available balance. The contract relies on an upstream return verification process and token availability. A relayer can delay a signed claim. The buyer can submit a direct claim using tQDAY before the return window closes.
