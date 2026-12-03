# Return Ledger on Aevum

Return Ledger extends this starter with tUSD8 return-window escrow, buyer-signed claims and a revocable merchant refund policy. The [judge guide](./JUDGE.md) covers the seven demo actions, receipt evidence and operating costs.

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

Order `0xa89ba69fa081e7e3985af163dffd2299e57f58b5dad47ea645a16df6302eaa9d` deposited 0.20 tUSD8. The operator runner matched the SKU, found documented damage, and registered the buyer-signed claim. The contract paid 0.10 tUSD8 to the fixed recipient. [Order receipt](https://aevum-return-ledger.vercel.app/order/0xa89ba69fa081e7e3985af163dffd2299e57f58b5dad47ea645a16df6302eaa9d#return-review) · [v6 demo video](https://youtu.be/7-XDT6ZkvWA)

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

A pilot would compare manual review time and order reconciliation before and after adding a capped refund policy, alongside checkout completion and the time each payment stays in escrow. Merchant adoption, willingness to fund escrow and willingness to pay remain open questions.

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

Open `http://localhost:3000` and follow the on-chain order link. `/order/live` accepts any Return Ledger order ID on the configured contract. The home page also includes a labeled synthetic walkthrough. [Vercel settings](#deploy-the-web-app-to-vercel)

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

`signPaymentAuthorization` prepares the same form of arguments for `payWithAuthorization`. `previewRefund` reads a decision using the public session address. The starter Checkout routes and relay are documented below.

### Operating limits

1. Funds stay in escrow through the return window. Signed claims depend on upstream item-return verification and timely relay.
2. A merchant can approve eligible registered claims outside the agent caps. Automated authority is a contract-level session, with independent merchant approval controls and smart-account/identity integrations outside this build.
3. tUSD8 transfer availability determines whether an allowed refund or release can complete. The contract offers direct claim submission and retry on transfer failure.
4. Merchant demand and willingness to escrow sales are untested. A pilot would measure checkout completion, manual review share, escrow duration and reconciliation time. Token compatibility, recovery and a contract audit are prerequisites for mainnet evaluation.


---

## Aevum Starter Kit

Everything you need to build and demo a stablecoin app on **QDay Aevum testnet** (chain `44005`):

- **Contracts (Foundry):** `Checkout.sol`, a minimal pay-per-order contract with two payment modes, plus tests that run against the real tUSD8 on a local fork.
- **Web app (Next.js):** a setup checker, a checkout with standard and gasless payments, on-chain receipts and an activity feed. Connect with MetaMask, Rabby, any browser wallet, or WalletConnect.
- **TypeScript examples:** sign and relay a gasless payment, read events past the 1,000-block log limit, and check a wallet's setup.
- **`@aevum-kit/aevum`:** chain config, ABIs and helpers shared by all of the above. Import it in your own code.

Fork it, rename `Checkout` into whatever you're building (an invoice, a ticket, payroll, a pledge), and keep the plumbing.

> **Judging counts activity on Aevum.** Contracts, payments and transfers must happen on Aevum testnet. Settling only on another chain (for example x402 on Base) doesn't count.

---

## Contents

- [Quickstart (5 minutes, no funds needed)](#quickstart-5-minutes-no-funds-needed)
- [Network details](#network-details)
- [Get test tokens](#get-test-tokens)
- [Deploy to Aevum testnet](#deploy-to-aevum-testnet)
- [Deploy the web app to Vercel](#deploy-the-web-app-to-vercel)
- [How the checkout works](#how-the-checkout-works)
- [Things that differ from Ethereum](#things-that-differ-from-ethereum)
- [Project layout](#project-layout)
- [Commands](#commands)
- [Submitting your project](#submitting-your-project)
- [FAQ](#faq)

---

## Quickstart (5 minutes, no funds needed)

You need [Node 22+](https://nodejs.org), [pnpm](https://pnpm.io/installation) and [Foundry](https://book.getfoundry.sh/getting-started/installation) (`foundryup`).

```bash
git clone --recursive https://github.com/qday-io/aevum-starter-kit.git
cd aevum-starter-kit
make install          # Solidity libs + JS packages
make check            # build, Shanghai opcode check, unit tests, fork tests
```

Run the whole app against a **local copy of Aevum**, with the real tUSD8 and free test balances:

```bash
# terminal 1: local copy of Aevum testnet on 127.0.0.1:8555 (chain 440050)
make fork

# terminal 2: deploy Checkout and give yourself test money
make deploy-fork                      # prints the Checkout address
make deal TO=<your wallet address>    # 100 tUSD8 + 10 tQDAY, on the fork only

cp web/.env.example web/.env.local
#   NEXT_PUBLIC_NETWORKS=fork,aevum
#   NEXT_PUBLIC_CHECKOUT_FORK=<address from deploy-fork>
#   RELAYER_PRIVATE_KEY=<a test key, see below>   (optional: enables gasless mode)
make dev                              # http://localhost:3000
```

Use the **Local fork / Aevum testnet** switcher in the app's header. The first time you pick the fork, your wallet offers to add "Aevum fork (local)" as a new network; after that, switching is one click and your real testnet network stays untouched.

**Why the fork has its own chain ID (440050):** it copies Aevum's state (accounts, balances, tUSD8) but anything you sign there, such as an EIP-3009 authorization or a permit, can't be replayed on the real testnet, and wallets never mix the two up. `make deploy-fork` also deploys from a random address nobody has the key to, so its contract addresses can't be claimed on the real testnet.

For a local relayer, any of anvil's [default test accounts](https://book.getfoundry.sh/anvil/#getting-started) works. Those keys are public, so the relayer refuses them on any chain but `make fork` and `make anvil`. When you add `aevum`, put a fresh test wallet's key in `RELAYER_PRIVATE_KEY` instead.

Want an empty chain instead of a fork? `make anvil` + `make deploy-local` deploys a `MockUSD8` (same decimals, EIP-712 domain and EIP-3009 functions as tUSD8) that anyone can mint with `make mint`.

---

## Network details

| | |
|---|---|
| Network | QDay Aevum Testnet |
| Chain ID | `44005` |
| RPC | `https://rpc-test.qday.info` (HTTPS only, no WebSocket) |
| Explorer | https://explorer-test.qday.info |
| Gas token | tQDAY (18 decimals) |
| Gas price | about 1 gwei. 1 tQDAY covers hundreds of contract calls. |
| EVM version | **Shanghai** |
| tUSD8 | [`0x456569838f1d43009A91ebA4263147Afd7233483`](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483), 6 decimals, USDC-style (EIP-2612 `permit`, EIP-3009 signed transfers), EIP-712 domain `name: "tUSD8"`, `version: "2"` |
| Multicall3 | `0xcA11bde05977b3631167028862bE2a173976CA11` |

All of this is in [`packages/aevum/src/chain.ts`](packages/aevum/src/chain.ts) and [`contracts.ts`](packages/aevum/src/contracts.ts).

---

## Get test tokens

- **Discord faucet (for Builder Challenge participants):** join the [QDay Discord](https://discord.gg/bYPhjmrSfK), react ✅ in `#verify`, then run `/faucet <your address>`. You get **1 tQDAY + 5 tUSD8**, once per Discord account and once per address. No Ethereum mainnet balance needed.
- **Web faucet:** https://faucet.qday.info. Check the page for its rules.
- **Local fork:** `make deal TO=<address>` for unlimited test balances. Nothing leaves your machine.

1 tQDAY is plenty for development: deploying `Checkout` costs well under 0.01 tQDAY.

---

## Deploy to Aevum testnet

Keep your deployer key out of files and shell history. Foundry's encrypted keystore asks for the key once and a password each time:

```bash
cast wallet import aevum-deployer --interactive   # paste the key of a TEST wallet
cast wallet address --account aevum-deployer      # fund this address from the faucet

make deploy-aevum ACCOUNT=aevum-deployer          # uses real tUSD8; MERCHANT defaults to the deployer
# MERCHANT=0x... make deploy-aevum ACCOUNT=aevum-deployer   to send payments elsewhere
```

Then set `NEXT_PUBLIC_CHECKOUT_AEVUM` in `web/.env.local` and add `aevum` to `NEXT_PUBLIC_NETWORKS`.

**Putting the web app online:** see [Deploy the web app to Vercel](#deploy-the-web-app-to-vercel). The same settings apply to any other host.

> Use a wallet made only for testing. Never paste a private key into chat, an issue, or a committed file.

**Contract verification:** use Blockscout with the exact deployment checkout. The example below is for the starter Checkout.

```bash
forge verify-contract <address> src/Checkout.sol:Checkout --chain-id 44005 \
  --verifier blockscout --verifier-url https://explorer-test.qday.info/api/
```

---

## Deploy the web app to Vercel

Import the fork containing this build and its `evidence/` files into Vercel. The Git root is the application workspace and the Vercel Root Directory is **`web`**. Enable **Include source files outside of the Root Directory in the Build Step** so Vercel can use the root pnpm lockfile, `packages/aevum` and the evidence files. Use the **Next.js** preset with default install, build and output settings, and select Node **22.x** or **24.x**. [Vercel monorepo setup](https://vercel.com/docs/monorepos) · [Shared source setting](https://vercel.com/docs/monorepos/monorepo-faq)

| Production variable | Value |
|---|---|
| `RETURN_LEDGER_ADDRESS` | `0x39da16012651C453b34703A416053F03Cfd9F472` |

The address is public. The Return Ledger order reader uses the public Aevum RPC. Its transaction submissions run in the operator CLI. Leave the optional starter Checkout relayer unconfigured for this deployment. After deploying, open the production domain in a signed-out session and confirm that the actual order, historical snapshots and CSV load. [Vercel deployment protection](https://vercel.com/docs/deployment-protection)

---

## How the checkout works

`Checkout` takes one token and one merchant address. Each `orderId` (any `bytes32`) can be paid once; the money goes straight to the merchant and the `Paid(orderId, payer, amount)` event is the receipt.

**Standard** (two transactions, buyer pays gas):

```
buyer ── approve(Checkout, amount) ──▶ tUSD8
buyer ── pay(orderId, amount) ───────▶ Checkout ── transferFrom ──▶ merchant
```

**Gasless** (one signature, the buyer needs no tQDAY):

```
buyer  ── signs ReceiveWithAuthorization(from, to=Checkout, value, validAfter, validBefore, nonce) ── off-chain
relayer ── payWithAuthorization(orderId, from, amount, …, v, r, s) ──▶ Checkout
           Checkout ── receiveWithAuthorization ──▶ tUSD8 ──▶ Checkout ──▶ merchant
```

Design choices you can reuse:

- The signed `nonce` must equal `Checkout.authorizationNonce(orderId)`. That binds the signature to one order, so a relayer can't reuse it to mark a different order as paid.
- `receiveWithAuthorization` (not `transferWithAuthorization`) means only the Checkout can pull the funds, so nobody can front-run the signature into a plain transfer.
- The contract doesn't know prices. Your app decides what an order costs (`priceOf` in [`web/src/lib/order.ts`](web/src/lib/order.ts)) and checks `paymentOf(orderId)` **and its amount** before delivering.

The web relayer ([`web/src/app/api/relay/route.ts`](web/src/app/api/relay/route.ts)) pays gas for anyone who calls it, so it has rails. Keep them if you build on it:

- It only calls `payWithAuthorization` on your Checkout, never anything else.
- It only relays the price your app set for that order. Otherwise anyone could burn your gas with 0.000001 tUSD8 payments.
- It skips orders that are already paid or already being submitted, and simulates before sending.
- It refuses anvil's public keys on a real network, caps the signature window at 1 hour, and rate-limits per IP and per payer with a daily cap.
- **The limits live in memory.** That works for `next start` on one server. On serverless hosts each instance has its own copy, so move them to a shared store (Redis, your database) before going live. Set `TRUSTED_IP_HEADER` to your host's client-IP header (`x-vercel-forwarded-for` on Vercel, `cf-connecting-ip` behind Cloudflare).

Known limits of this example contract, worth fixing in yours:

- **Anyone can pay any order, with any amount.** `pay(orderId, 1)` marks an order as paid for 0.000001 tUSD8, and can front-run the real buyer (whose transaction then reverts with `AlreadyPaid`). Never ship on `isPaid` alone: compare the amount (and the payer, if it matters). For production, key payments by `keccak256(payer, orderId)` or have the merchant sign each quote.
- Use unguessable order ids (the app uses random 32 bytes). Sequential invoice numbers can be claimed in advance.
- The merchant is fixed at deploy time, and tokens sent straight to the contract are stuck.

Code to read, in order:

1. [`contracts/src/Checkout.sol`](contracts/src/Checkout.sol)
2. [`contracts/test/Checkout.t.sol`](contracts/test/Checkout.t.sol): every rule above as a test
3. [`contracts/test/fork/AevumFork.t.sol`](contracts/test/fork/AevumFork.t.sol): the same flows against the real tUSD8
4. [`examples/src/pay-gasless.ts`](examples/src/pay-gasless.ts): sign + relay in about 40 lines
5. [`web/src/app/checkout/page.tsx`](web/src/app/checkout/page.tsx): both modes in the UI

---

## Things that differ from Ethereum

| | What happens | What to do |
|---|---|---|
| **Shanghai EVM** | Cancun opcodes (`MCOPY`, `TSTORE`/`TLOAD`, blob ops) don't exist. Code compiled for Cancun deploys fine, then reverts with `invalid opcode`. | Keep `evm_version = "shanghai"` in `foundry.toml` (already set). `make build` runs [`tools/check-shanghai.mjs`](tools/check-shanghai.mjs) to catch it. Don't use OpenZeppelin's `*Transient` contracts. |
| **anvil hides it** | A plain `anvil --fork-url` runs Cancun, so bad bytecode passes local tests. | Always add `--hardfork shanghai` (the Makefile does). |
| **1,000-block log limit** | `eth_getLogs` over more than 1,000 blocks fails. | Use `getLogsChunked` from `@aevum-kit/aevum`. Store your deploy block and start from there. |
| **No WebSocket RPC** | `watchContractEvent` over WS won't connect. | Poll over HTTPS (viem's default for `http()` transports). |
| **Explorer verification** | Blockscout serves verified ReturnLedger source. | See [testnet evidence](#inspect-the-testnet-demo). |
| **Legacy transactions** | The kit's scripts and relayer send legacy (type 0) transactions, the same as QDay's own faucet. | `--legacy` in `forge script`, `type: "legacy"` in viem. |

---

## Project layout

```
contracts/            Foundry project
  src/ReturnLedger.sol  order escrow, signed claims and scoped refund policy
  src/Checkout.sol      the starter example contract
  src/mocks/MockUSD8.sol  local tUSD8 stand-in (anyone can mint)
  test/                 unit tests + test/fork (real tUSD8 on a fork)
  script/DeployReturnLedger.s.sol  Aevum Return Ledger deployment
  script/Deploy.s.sol   starter Checkout deployment
packages/aevum/       chain config, ABIs, EIP-3009 typed data, getLogsChunked
web/                  Next.js app (wagmi + RainbowKit)
  src/app/page.tsx        walkthrough and Aevum evidence
  src/app/order/         public Return Ledger receipt and contract decision views
  src/app/setup/         starter setup check
  src/app/checkout/       standard + gasless checkout
  src/app/receipts/       receipt read from the chain
  src/app/activity/       Paid events, read in 1,000-block chunks
  src/app/api/relay/      gasless relayer (server-side)
  src/app/globals.css     every color and font; edit to rebrand
evidence/             testnet receipts and source/finality verification
examples/             runnable TypeScript scripts
tools/check-shanghai.mjs  fails the build on Cancun-only opcodes
LICENSE, NOTICE.md     MIT license and third-party licenses
```

---

## Commands

```
make install        Fetch Solidity libs and JS packages
make build          Compile contracts and check they are Shanghai-safe
make test           Unit tests (local, no network)
make test-fork      Tests against the real tUSD8 on a local fork of Aevum
make check          Build, tests and typecheck (CI also runs pnpm build)
make anvil          Empty local chain (31337) with Aevum's EVM rules
make fork           Local copy of Aevum testnet on 127.0.0.1:8555 (chain 440050)
make deploy-local   Deploy MockUSD8 + Checkout to `make anvil`
make deploy-fork    Deploy Checkout (real tUSD8) to `make fork`
make deploy-aevum   Deploy Checkout to Aevum testnet (ACCOUNT=<keystore>)
make mint           `make anvil` only: mint MockUSD8 (TO=, CHECKOUT=, AMOUNT=)
make deal           `make fork` only: give TO tUSD8 and tQDAY
make dev            Start the web app on http://localhost:3000
```

Examples (copy `examples/.env.example` to `examples/.env` first):

```bash
pnpm example check-setup      # chain, block, gas price and balances of ADDRESS
pnpm example pay-gasless      # BUYER_KEY signs, RELAYER_KEY submits
pnpm example read-payments    # every Paid event, 1,000 blocks at a time
```

---

## Submitting your project

Make it easy for judges to check your on-chain activity:

- Contract addresses on Aevum testnet (`44005`), with explorer links.
- A link to the exact commit you deployed.
- A few transaction hashes that show your app working (the receipt page and the activity page show them).
- A short demo video or a live URL.

Read the official rules on the DoraHacks challenge page. They win over anything here.

### Licenses and credit

The organizers confirmed that boilerplate, scaffolding and templates are allowed, as long as their license permits the use. This kit is MIT licensed, so you can build on it.

- Put a permissive open-source license on your repo, usually MIT or Apache 2.0.
- If you start from this kit, keep its `LICENSE` file (or its copyright notice) and say so in your README, for example: "Based on Aevum Starter Kit (MIT, PQA Labs)".
- Keep the original copyright and license headers in any file you copy from another project.
- Put a short comment above any code snippet you borrow, naming the source repo, author and license.
- List your third-party dependencies and their licenses in your README or a `NOTICE` file. [NOTICE.md](NOTICE.md) shows one way to do it.
- If you copy a whole directory or library, keep its original `LICENSE` file in that folder.

---

## FAQ

**Do I have to use `Checkout`?** No. It's an example. Keep the parts you need (`packages/aevum`, the chunked log reader, the setup checker) and replace the rest.

**Can I use account abstraction?** It isn't required for this challenge, and there's no officially supported bundler or paymaster. A normal wallet plus tUSD8 payments is enough. To spare users gas, use the gasless checkout in this kit (EIP-3009 with a relayer). For budgets, limits, expiry and revoke, write them into your own contract. You can deploy your own ERC-4337 setup if you want to, but the team won't support or debug it.

**Can I use Hardhat?** Yes. Set `evmVersion: "shanghai"` in the Solidity settings, and `hardfork: "shanghai"` for the Hardhat network.

**My transaction fails with `invalid opcode`.** You compiled for Cancun. See [Things that differ from Ethereum](#things-that-differ-from-ethereum).

**`eth_getLogs` errors on a big range.** Split it into 1,000-block chunks with `getLogsChunked`.

**Where do I ask for help?** In the [QDay Discord](https://discord.gg/bYPhjmrSfK)'s Builder Challenge channels (verify first to see them), Monday to Friday, 10:00 to 18:00 HKT.

**`pnpm audit` reports high advisories in `zod` and `decode-uri-component`.** Both come in through WalletConnect (`@reown/appkit-wallet` pins `zod` 3.22.4; `@walletconnect/utils` 2.21 uses `query-string`). They run only in the browser, are only reached when you set `NEXT_PUBLIC_WC_PROJECT_ID`, and at worst slow down the user's own tab. The relay route doesn't load them. The fix is upstream: RainbowKit moving to wagmi 3 brings WalletConnect 2.26, which drops `query-string`. Forcing newer versions with `pnpm.overrides` swaps in major versions WalletConnect wasn't tested with, so the kit doesn't.

---

MIT licensed, © 2026 PQA Labs. See [LICENSE](LICENSE). Third-party licenses are listed in [NOTICE.md](NOTICE.md).
