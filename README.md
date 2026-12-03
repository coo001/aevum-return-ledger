# Return Ledger on Aevum

Return Ledger holds each tUSD8 order in escrow through its return window. Buyers sign refund claims, a capped and revocable agent session pays the small ones, and the merchant approves or rejects the rest. Every decision lands on one public order receipt.

**[Demo video (2:50)](https://youtu.be/7-XDT6ZkvWA)** · **[Live app](https://aevum-return-ledger.vercel.app)** · [Judge guide](./JUDGE.md) · [Verified contract](https://explorer-test.qday.info/address/0x39da16012651c453b34703a416053f03cfd9f472?tab=contract) · [Receipt index](./evidence/live-order-receipts.md)

## Four recorded orders on Aevum Testnet

Each row is a 0.20 tUSD8 order paid on chain 44005. The receipt link opens the wallet-free order page and the key transaction opens Blockscout. Amounts are tUSD8.

<!-- orders:start -->
| Path | Receipt | Key transaction | Refunded | Settled to merchant | Escrow |
|---|---|---|---:|---:|---:|
| Automatic refund | [`v6-live-20261203`](https://aevum-return-ledger.vercel.app/order/0xa89ba69fa081e7e3985af163dffd2299e57f58b5dad47ea645a16df6302eaa9d) | [Automatic refund, block 4,724,689](https://explorer-test.qday.info/tx/0x952ecaa75953c867d6479f4d85209df00ac35efc12ba27699f8e3c43a67c17fa) | 0.10 | 0.10 | 0.00 |
| Held, then merchant-approved | [`v7-hold-20261203`](https://aevum-return-ledger.vercel.app/order/0xb6bd28d8c3b0e33a34d6125e2733491a179298d69b6da03e80935062b0a5a5db) | [Merchant approval, block 4,733,522](https://explorer-test.qday.info/tx/0x734985199a21609ce04dad8086e5ca0fd232573a1609fb1453fe2a15d813459c) | 0.10 | 0.10 | 0.00 |
| Rejected at intake, no claim | [`v7-reject-20261203`](https://aevum-return-ledger.vercel.app/order/0x64caaac0d39b5247c2118c42069de400ae370c55ad228b62f6704bb29396d1ab) | [Full settlement, block 4,734,175](https://explorer-test.qday.info/tx/0xc129687cadd33400de15574725dfa10c70ab5ed7cad4e081c63bf126313202c8) | 0.00 | 0.20 | 0.00 |
| Payment link, no return | [`v7-checkout-20261203`](https://aevum-return-ledger.vercel.app/order/0x82a087b7656b8afee8e41cea03a3cfa4b0d6432c140a7cad8d8f591b0baf32c5) | [Link payment, block 4,733,547](https://explorer-test.qday.info/tx/0x7f203c209363444b880c11e5274d9576800af9b2827b3abaaeb3e90b8208a7e8) | 0.00 | pending | 0.20 |
<!-- orders:end -->

The original seven-action demo order (1.20 deposited, 0.35 refunded, 0.85 settled, two denials that moved zero) is in [Inspect the testnet demo](#inspect-the-testnet-demo). Fees for every transaction above are in the [receipt index](./evidence/live-order-receipts.md), and per-path totals are in [Measured cost per path](#measured-cost-per-path).

## Inspect the testnet demo

Open **Open on-chain order** on the app home page or use the path below. The wallet-free page queries Aevum over HTTPS. It shows the latest receipt and links the seven observed actions to their historical block snapshots, Explorer receipts and the downloadable CSV.

From the same home page, **Try live merchant policy** opens the demo merchant's current policy, including its per-claim cap, UTC-day usage, generation, expiry and revocation status. The policy page can also look up another merchant or read a historical block. The order's **Agent decision log** links each observed decision to its inputs, reason and receipt. **Open recorded Aevum return review** opens the v6 order and its actual Aevum receipts. The expandable **Synthetic walkthrough** offers a separate practice flow. [Live app](https://aevum-return-ledger.vercel.app) · [Judge guide](./JUDGE.md#agent-return-decisions)

```text
/order/0x223524b27806b15922c9fb2b39990f6ed9d9efc8fd495708212a03be8d7e1fc7
```

**Run `live-20261202-a`** · 1.20 tUSD8 deposited, 0.20 automatically refunded, 0.15 manually refunded, 0.85 settled, and 0 left in escrow. The daily-cap and duplicate denials moved zero tUSD8. [Journal](./evidence/demo-live-20261202-a.json) · [Full CSV](./evidence/demo-live-20261202-a.csv)

| Representative transaction | tUSD8 moved | Gas used | To receipt (s) | Included block |
|---|---:|---:|---:|---:|
| [Deposit](https://explorer-test.qday.info/tx/0x28cf26316b0454d1c7b6f6d4777ac3c819465104ba97acac7646a65980512463) | 1.20 | 191,377 | 2.87 | 4,669,460 |
| [Automatic refund](https://explorer-test.qday.info/tx/0x3f6df0026761bb476bc8b8d49379e7329487ed1e8b3c4bd2f97e6536ee84ddae) | 0.20 | 172,338 | 3.05 | 4,669,469 |
| [Daily cap denial](https://explorer-test.qday.info/tx/0x8e4fd5445ee7711b97b447f569880ee7605a8869aafe6bc7ed3afdb4a8db7d39) | 0.00 | 63,598 | 2.98 | 4,669,478 |
| [Duplicate denial](https://explorer-test.qday.info/tx/0xb34cf468c967b9f652a0426de8a9aa3a85d5dfe6efd280cef0b4e2f4f28c3126) | 0.00 | 54,468 | 2.97 | 4,669,483 |
| [Merchant approval](https://explorer-test.qday.info/tx/0xd6e4b319062587e9a7dd096a05e83de7bdee8b160525f03899a6342782ae2b9a) | 0.15 | 96,166 | 3.07 | 4,669,487 |
| [Revoke session](https://explorer-test.qday.info/tx/0xe4ae6a6c81770f2a09e0d69039e3656262c14540a8158257b2ad47f226206441) | 0.00 | 49,870 | 2.76 | 4,669,491 |
| [Settlement](https://explorer-test.qday.info/tx/0x8c0b43a28b9c18b4d5cc0230c3d69f8abe2163a6de85ca0929333957195deaf4) | 0.85 | 98,477 | 2.82 | 4,669,759 |

Receipt timings include submission and polling. On 2026-12-02 at 11:19:24 UTC the RPC reported `finalized` at **4,676,200**, past the settlement block **4,669,759**. [Verification record](./evidence/verification-live-20261202-a.json)

The contract is `0x39da16012651C453b34703A416053F03Cfd9F472` on chain 44005. Deployment block **4,669,424**, source commit `8fd047de25e229e234ab74181c6b81c902e369d2`. Blockscout reported full source verification with Solidity 0.8.24 and Shanghai. [Verified source](https://explorer-test.qday.info/address/0x39da16012651c453b34703a416053f03cfd9f472?tab=contract) · [Blockscout API](https://explorer-test.qday.info/api/v2/smart-contracts/0x39da16012651c453b34703a416053f03cfd9f472) · [Deployment tx](https://explorer-test.qday.info/tx/0x0cad0ac2228e0f66d805752e416eb3cec009929d001c6acbb690cdd01dfc1661) · [Deployment JSON](./evidence/deployment-0x39da16012651c453b34703a416053f03cfd9f472.json)

## Live intake run `v6-live-20261203`

Order `0xa89ba69fa081e7e3985af163dffd2299e57f58b5dad47ea645a16df6302eaa9d` deposited 0.20 tUSD8. The operator runner matched the SKU, found documented damage, and registered the buyer-signed claim. The contract paid 0.10 tUSD8 to the fixed recipient. [Order receipt](https://aevum-return-ledger.vercel.app/order/0xa89ba69fa081e7e3985af163dffd2299e57f58b5dad47ea645a16df6302eaa9d#return-review) · [Demo video](https://youtu.be/7-XDT6ZkvWA)

| Transaction | Event | Included block | tUSD8 moved |
|---|---|---:|---:|
| [Create order](https://explorer-test.qday.info/tx/0x540b506226f8f7606c5cfc9b9776717fcef6a1217eed744a0c7e59a1eb90ffb4) | `OrderCreated` | 4,724,670 | 0.000000 |
| [Deposit](https://explorer-test.qday.info/tx/0x9deecd094950a27963a8dc5cd20addc634475eadf85e6d143b11c68455c6d720) | `Paid` | 4,724,674 | 0.200000 |
| [Register signed claim](https://explorer-test.qday.info/tx/0xfda1296bc85f52610d7272d486274e8ccdd455238226177c36c371f882fb0587) | `RefundRequested` | 4,724,679 | 0.000000 |
| [Grant session epoch 2](https://explorer-test.qday.info/tx/0x71242056f9c9f0642a1ba9233be9bd70fcfbf44f13d0fee234d170b4b4e620a2) | `SessionGranted` | 4,724,685 | 0.000000 |
| [Automatic refund](https://explorer-test.qday.info/tx/0x952ecaa75953c867d6479f4d85209df00ac35efc12ba27699f8e3c43a67c17fa) | `RefundExecuted` | 4,724,689 | 0.100000 |

The first receipt set ends at the automatic refund, with 0.10 tUSD8 still held at that block. The live receipt index lists each recorded order, its latest settlement evidence and measured fees. [Live receipt index](./evidence/live-order-receipts.md) · [Evidence JSON](./evidence/live-returns.json)

## Merchant demand

MoonPay Commerce supports direct peer-to-peer checkout with USDC. It directs buyers to the merchant for refunds and gives merchants a transaction dashboard with refunds and CSV export. Shopify Payments also documents wallet-based USDC checkout, merchant payout options and order refunds. These are workflows a wallet-first shop already has to operate. [MoonPay Commerce FAQ](https://support.moonpay.com/en/articles/466267-moonpay-commerce-faqs) · [Shopify USDC checkout and refunds](https://help.shopify.com/en/manual/payments/shopify-payments/local-payment-methods/usdc-payments#refunds-when-accepting-usdc-payments)

### Merchant workflow map

The left column quotes what each provider's help page asks the merchant or buyer to do. The right columns name the Return Ledger event and the receipt CSV columns that carry the same step. CSV columns are from the [demo receipt CSV](./evidence/demo-live-20261202-a.csv).

| Documented step today | Source | Return Ledger event | CSV columns | What the merchant stops doing by hand |
|---|---|---|---|---|
| Buyer pays from a payment link, peer to peer | MoonPay | `OrderCreated`, `Paid` | `order_id`, `action`, `moved_tusd8`, `tx_url` | Matching a wallet transfer to a shop order. The order ID is in the payment itself. |
| Buyer contacts the merchant directly for a refund. The provider cannot reverse a payment or resolve disputes. | MoonPay | `RefundRequested` | `event`, `from`, `block`, `snapshot_path` | Collecting the request over email or chat. The buyer signs amount and recipient, and the claim is registered against the order. |
| Merchant issues the refund from the Transactions tab | MoonPay | `RefundExecuted` (agent session within caps, or merchant approval) | `decision`, `moved_tusd8`, `fee_wei` | Issuing each small refund manually. Claims within the per-claim and daily caps pay without a merchant action. |
| A sufficient USDC balance is required to process a refund when payouts are in USDC | Shopify | `Paid` holds the order in escrow, `RefundExecuted` pays from it | `moved_tusd8` | Keeping a separate refund float. The refund comes out of the order's own escrow. |
| Customers cannot open disputes on USDC orders | Shopify | `RefundRejected` with a reason code | `event`, `decision` | Explaining a denial case by case. The denial and its reason are public and moved zero tokens. |
| Merchant claims the USDC balance to a wallet from the Payouts page | Shopify | `Released` after the return deadline | `moved_tusd8`, `block` | Working out which sales are past their return window before moving funds. |
| Merchant exports transactions as CSV for reporting | MoonPay | All of the above for one order | All 18 columns, one row per transaction | Joining the payment export, refund records and payout into one order trail. |

These are the steps a pilot would time. Whether merchants see this as worth holding funds in escrow is not established.

### Measured cost per path

Totals are summed from the receipts in [`evidence/live-returns.json`](./evidence/live-returns.json) at the observed gas price of 1 gwei. The merchant and its relayer account paid every fee. The buyer only signed. Regenerate both generated tables with `python3 script/readme_tables.py`.

<!-- costs:start -->
| Path | Per-order transactions | Gas used | Fee (tQDAY) | Return window |
|---|---|---:|---:|---:|
| Automatic refund | 5 · create + deposit + claim + refund + release | 637,883 | 0.000637883 | 10 min |
| Held, then merchant-approved | 5 · create + deposit + claim + approval + release | 598,722 | 0.000598722 | 10 min |
| Rejected at intake, no claim | 3 · create + deposit + release | 374,281 | 0.000374281 | 10 min |
| Payment link, no return | 2 · create + deposit (release pending) | 288,160 | 0.000288160 | 10 min |
<!-- costs:end -->

The session grant is a merchant-wide policy transaction, not a per-order cost: 45,440 gas for the epoch 2 grant recorded with the first order. tQDAY is a testnet token with no market price, so these figures compare paths in gas and do not estimate a mainnet cost. The demo orders used a 10-minute return window. During that window the unrefunded balance stays in escrow, which is the working-capital cost a merchant would weigh against the review time saved.

A pilot would record, per order, the columns of the two tables above: path, refunded, settled, escrow time, gas and merchant actions taken. It would compare manual review time and order reconciliation before and after adding a capped refund policy, alongside checkout completion. Merchant adoption, willingness to fund escrow and willingness to pay remain open questions.

## Add Return Ledger to a payment link

Create an order with the exact tUSD8 amount, payment deadline and return window. Save the order ID with your shop order and share `paymentLink(origin, orderId)`. The same link opens the public order details before payment and the receipt after payment. In your checkout integration, the buyer authorizes the EIP-3009 deposit with their wallet. Your relayer submits the authorization, waits for `Paid` and records the Explorer receipt. [TypeScript example](./examples/src/return-payment-link.ts)

```ts
import { paymentLink, prepareLinkedPayment } from "./examples/src/return-payment-link";

const url = paymentLink(publicReceiptOrigin, orderId);
const call = await prepareLinkedPayment(url, {
  client, wallet: buyerWallet, account: buyer, ledger, refundRecipient: buyer, validBefore,
}, expectedMerchant);
// In the merchant's private relayer, submit call with writeContract and wait for Paid.
```

Use Aevum Testnet, the configured ledger, and your authenticated merchant address. Confirm order amount, recipient and deadline with the buyer before signing. The demo's `checkout-open` links a created order and `checkout` verifies the link before signing and recording one payment. [Checkout transaction and fee in the receipt index](./evidence/live-order-receipts.md)

- MoonPay Commerce documents merchant refunds and a transaction CSV for direct wallet payments. Return Ledger attaches the signed claim and decision to the original order.
- Shopify documents wallet checkout, refunds and merchant payouts. Return Ledger adds a revocable automatic refund cap and holds the unrefunded order balance until the return deadline.
- For reconciliation, the original Return Ledger demo CSV brings the payment, decisions and payout into one order trail. [MoonPay Commerce FAQ](https://support.moonpay.com/en/articles/466267-moonpay-commerce-faqs) · [Shopify USDC checkout and refunds](https://help.shopify.com/en/manual/payments/shopify-payments/local-payment-methods/usdc-payments#refunds-when-accepting-usdc-payments) · [Example CSV](./evidence/demo-live-20261202-a.csv)

## Record operator-funded returns

Use `script/live_return.py` with Python 3 and Foundry. Read the buyer balance and gas first with `plan --run-id <id> --orders 3`. The aggregate plan reserves up to 0.60 tUSD8 for three orders, with up to 0.20 per order. `run` takes the intake fields and three local Foundry accounts. Matching SKUs with documented damage register a signed claim before an automatic refund policy check. Missing evidence registers a claim and stops for a separate `approve` command. A SKU mismatch stops before any claim is registered.

Use `settle` after each return deadline to release the remaining tUSD8 to the merchant and record zero order escrow. Use `extend-session` to grant the demo key a later expiry at the existing 0.10 per-claim and 0.30 UTC-day caps. Use `report` to regenerate the linked receipt table from the verified journal index. Re-run with the same ID and inputs after an interruption. [Operator script and flags](./script/live_return.py) · [Evidence index](./evidence/live-returns.json)

## Run the public read pages locally

Use Node 22+ and the repository's pnpm workspace, from the repository root. The Return Ledger order and merchant pages use the public deployment address.

```sh
pnpm install --frozen-lockfile
pnpm --filter web build
RETURN_LEDGER_ADDRESS=0x39da16012651C453b34703A416053F03Cfd9F472 pnpm --filter web start
```

Open `http://localhost:3000` and follow the on-chain order link. `/order/live` accepts any Return Ledger order ID on the configured contract. The home page also includes a labeled synthetic walkthrough. [Vercel settings](./docs/STARTER.md#deploy-the-web-app-to-vercel)

## How Return Ledger works

```mermaid
sequenceDiagram
    participant Buyer
    participant Relayer as Merchant relayer / agent
    participant Ledger as ReturnLedger on Aevum
    participant Merchant
    participant Receipt as Public order page
    Merchant->>Ledger: Create order and grant capped session
    Buyer-->>Relayer: EIP-3009 payment authorization
    Relayer->>Ledger: Deposit tUSD8 into order escrow
    Buyer-->>Relayer: EIP-712 refund claim
    Relayer->>Ledger: Register signed claim and request execution
    Ledger-->>Buyer: Send refund to fixed recipient if policy permits
    Merchant->>Ledger: Approve held claim or revoke session
    Merchant->>Ledger: Release remainder after return window
    Receipt->>Ledger: Read order, session and claim decisions at one block
```

Buyer signatures fix the amount and refund recipient. One merchant policy applies to all of that merchant's orders, with a per-claim cap, shared UTC-day allowance, expiry and revocation. A merchant can approve a registered claim within available escrow before the deadline. The read page calls `previewRefund` with the public session address. The buyer can submit a direct claim with tQDAY if a relayer delays submission.

The operator CLI provides `check`, `demo` and `record-deployment`. Deployment uses a Foundry script pinned to official tUSD8. [Operator CLI](./contracts/script/return_ledger_demo.py) · [Foundry deployment](./contracts/script/DeployReturnLedger.s.sol)

The operator sets `CONTRACTS` to the absolute Foundry project directory, `PF` to the merchant's absolute password file path and `LEDGER` to the address from the deployment receipt.

```sh
forge script --root "$CONTRACTS" "$CONTRACTS/script/DeployReturnLedger.s.sol:DeployReturnLedger" \
  --rpc-url https://rpc-test.qday.info --legacy --broadcast \
  --account aevum-merchant --password-file "$PF"
(cd "$CONTRACTS" && forge verify-contract --chain-id 44005 --verifier blockscout \
  --verifier-url https://explorer-test.qday.info/api \
  "$LEDGER" src/ReturnLedger.sol:ReturnLedger)
```

Use the exact deployment checkout for source verification. [QDay contract verification](https://wiki.qday.info/Knowledge/technical/developer-guide/contract-verification)

The shared package returns typed arguments ready for a relayer. The application supplies a public client, the buyer's wallet client and the user's selected refund terms:

```ts
import { returnLedgerAbi, signRefundClaim } from "@aevum-kit/aevum";

const args = await signRefundClaim({ client, wallet, account, ledger, orderId, claimId, amount, validBefore });
const claimCall = { address: ledger, abi: returnLedgerAbi, functionName: "requestRefundWithSignature", args } as const;
// Pass claimCall to the merchant's selected relayer after user approval.
```

`signPaymentAuthorization` prepares the same form of arguments for `payWithAuthorization`. `previewRefund` reads a decision using the public session address. The starter Checkout routes and relay are documented in the [starter guide](./docs/STARTER.md).

### Operating limits

1. Funds stay in escrow through the return window. Signed claims depend on upstream item-return verification and timely relay.
2. A merchant can approve eligible registered claims outside the agent caps. Automated authority is a contract-level session, with independent merchant approval controls and smart-account/identity integrations outside this build.
3. tUSD8 transfer availability determines whether an allowed refund or release can complete. The contract offers direct claim submission and retry on transfer failure.
4. Merchant demand and willingness to escrow sales are untested. A pilot would measure checkout completion, manual review share, escrow duration and reconciliation time. Token compatibility, recovery and a contract audit are prerequisites for mainnet evaluation.

## Starter kit and license

Return Ledger is based on Aevum Starter Kit (MIT, PQA Labs). The starter's own quickstart, network details, Checkout example, commands and FAQ are in [docs/STARTER.md](./docs/STARTER.md). MIT licensed. See [LICENSE](LICENSE). Third-party licenses are listed in [NOTICE.md](NOTICE.md).
