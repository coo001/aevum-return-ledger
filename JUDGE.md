# Judge guide · Return Ledger

On Aevum Testnet, a buyer signs a tUSD8 deposit and two refund claims. The merchant authorizes an agent to settle claims within per-claim and daily limits. The contract holds the order balance through the return window and releases the remainder to the merchant.

## Try the live app

From the home page, click **Try live merchant policy**. Open **At automatic refund review** and **After revocation** to compare session authority and UTC-day usage using the same public RPC. No wallet is required. The historical blocks preserve that UTC day's usage even after a new day begins. [Live app](https://aevum-return-ledger.vercel.app) · [Merchant policy](https://aevum-return-ledger.vercel.app/merchant)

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

All 11 run receipts and the deployment receipt matched the Aevum RPC on recheck. The node reported `finalized` at **4,676,200** on 2026-12-02 at 11:19:24 UTC, past the settlement block **4,669,759**. [Finalized block observed](https://explorer-test.qday.info/block/4676200) · [Run journal](./evidence/demo-live-20261202-a.json) · [CSV with all 11 receipts and snapshot paths](./evidence/demo-live-20261202-a.csv)

## Agent return decisions

Open **Agent decision log** on the order receipt. The recorded Aevum run used buyer-signed claims and contract rules to gate the agent's attempts. Each log entry links to its claim, block snapshot and event receipt.

| Agent input | Why the contract allowed or refused execution | Recorded result |
|---|---|---|
| Buyer-signed 0.20 tUSD8 claim; active session; 0.00 used | The return window was open and 0.20 fit both the 0.25 per-claim cap and 0.30 UTC-day cap. | 0.20 to the fixed refund recipient. [RefundExecuted](https://explorer-test.qday.info/tx/0x3f6df0026761bb476bc8b8d49379e7329487ed1e8b3c4bd2f97e6536ee84ddae) |
| Buyer-signed 0.15 tUSD8 claim; 0.20 used | The request fit the per-claim cap, but 0.20 + 0.15 exceeded the 0.30 daily cap. | Zero moved. The merchant later approved the same claim manually. [RefundRejected · DailyLimit](https://explorer-test.qday.info/tx/0x8e4fd5445ee7711b97b447f569880ee7605a8869aafe6bc7ed3afdb4a8db7d39) |
| First 0.20 tUSD8 claim ID submitted again | The claim had already been paid. | Zero moved. [RefundRejected · AlreadyRefunded](https://explorer-test.qday.info/tx/0xb34cf468c967b9f652a0426de8a9aa3a85d5dfe6efd280cef0b4e2f4f28c3126) |

Open **Recorded Aevum execution** on the v6 order to inspect the demo intake, rule-based decision, signed claim and refund receipt. The comparison uses a separate paid order for each route. Missing evidence holds a registered claim for merchant review. A mismatched SKU ends at intake, with zero registered claims. The buyer-signed claim and contract policy still gate automatic execution. [Operator script](./script/live_return.py)

## Live intake run `v6-live-20261203`

Order `0xa89ba69fa081e7e3985af163dffd2299e57f58b5dad47ea645a16df6302eaa9d` deposited 0.20 tUSD8. The operator runner matched the SKU, found documented damage, and registered the buyer-signed claim. The contract paid 0.10 tUSD8 to the fixed recipient. [Order receipt](https://aevum-return-ledger.vercel.app/order/0xa89ba69fa081e7e3985af163dffd2299e57f58b5dad47ea645a16df6302eaa9d#return-review) · [v6 demo video](https://youtu.be/7-XDT6ZkvWA)

| Transaction | Event | Included block | tUSD8 moved |
|---|---|---:|---:|
| [Create order](https://explorer-test.qday.info/tx/0x540b506226f8f7606c5cfc9b9776717fcef6a1217eed744a0c7e59a1eb90ffb4) | `OrderCreated` | 4,724,670 | 0.000000 |
| [Deposit](https://explorer-test.qday.info/tx/0x9deecd094950a27963a8dc5cd20addc634475eadf85e6d143b11c68455c6d720) | `Paid` | 4,724,674 | 0.200000 |
| [Register signed claim](https://explorer-test.qday.info/tx/0xfda1296bc85f52610d7272d486274e8ccdd455238226177c36c371f882fb0587) | `RefundRequested` | 4,724,679 | 0.000000 |
| [Grant session epoch 2](https://explorer-test.qday.info/tx/0x71242056f9c9f0642a1ba9233be9bd70fcfbf44f13d0fee234d170b4b4e620a2) | `SessionGranted` | 4,724,685 | 0.000000 |
| [Automatic refund](https://explorer-test.qday.info/tx/0x952ecaa75953c867d6479f4d85209df00ac35efc12ba27699f8e3c43a67c17fa) | `RefundExecuted` | 4,724,689 | 0.100000 |

The first receipt set ends at the automatic refund, with 0.10 tUSD8 still held at that block. The live receipt index lists each recorded order, its latest settlement evidence and measured fees. [Live receipt index](./evidence/live-order-receipts.md) · [Evidence JSON](./evidence/live-returns.json)

## Payment-link integration

The merchant creates an order and shares its URL. The buyer signs the exact EIP-3009 authorization in the integrating checkout, and the merchant's relayer submits it. The public link displays the resulting receipt. The demo uses a dedicated order for the payment-link transaction. Open the receipt index for its `Paid` block, gas and Explorer link after the operator records it. [Integration example](./examples/src/return-payment-link.ts) · [Checkout proof](./evidence/live-order-receipts.md)

| Payment and liquidity | tUSD8 in escrow | Window | Gas |
|---|---:|---:|---:|
| Measured v6 deposit | 0.20 | 10 minutes | 191,369 gas, 0.000191369 tQDAY |
| After the v6 automatic refund | 0.10 | Until the same deadline | 135,335 gas for the refund |
| Payment-link example at planned amount | 0.20 | 10 minutes | Paid receipt records actual gas |
| After release, without a refund | 0.00 | Deadline passed | Separate settlement receipt |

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

MoonPay Commerce's USDC-capable payment links are direct peer-to-peer payments. Buyers contact the merchant for refunds, and merchants can issue refunds and export transaction data. Shopify documents wallet-based USDC checkout, native refunds and merchant settlement options. This supports the refund and reconciliation use case for wallet payments. It leaves the value of return-window escrow and willingness to adopt open to a pilot. Measure operator time per return, claim review rate and cash held per order. [MoonPay Commerce FAQ](https://support.moonpay.com/en/articles/466267-moonpay-commerce-faqs) · [Shopify USDC checkout and refunds](https://help.shopify.com/en/manual/payments/shopify-payments/local-payment-methods/usdc-payments#refunds-when-accepting-usdc-payments)

The merchant can manually approve registered claims up to the order's available balance. The contract relies on an upstream return verification process and token availability. A relayer can delay a signed claim. The buyer can submit a direct claim using tQDAY before the return window closes.
