import Link from "next/link";
import { zeroAddress, type Address, type Hex } from "viem";
import { addressUrl, links, txUrl } from "@aevum-kit/aevum";
import { demo, deployment } from "@/lib/live-demo";
import { findCheckout, findLiveReturn } from "@/lib/live-returns";
import { readLedgerOrder } from "@/lib/return-ledger";
import { LiveEvidence } from "./LiveEvidence";
import { AgentDecisionLog } from "./AgentDecisionLog";
import { MerchantPolicyDetails, policyStatus, tokenAmount as amount, utcDate as date } from "./MerchantPolicy";
import { PreviewShell } from "./PreviewShell";
import { RecordedReturn } from "./RecordedReturn";
import { ReturnReview } from "./ReturnReview";
import styles from "./preview.module.css";

const decisionLabels: Record<string, string> = {
  Executed: "Eligible for automatic refund",
  UnknownClaim: "Unknown claim",
  AlreadyRefunded: "Already refunded",
  InsufficientEscrow: "Insufficient escrow",
  PerClaimLimit: "Above the per-claim cap",
  DailyLimit: "Above the daily cap",
  InactiveSession: "Session inactive",
  NoSession: "No agent session",
  NotPaid: "Awaiting payment",
  ReturnsClosed: "Return window closed",
  WrongSessionKey: "Wrong session key",
  WrongSessionEpoch: "Wrong session generation",
  InvalidSessionKey: "Session key matches the buyer or refund recipient",
  LookupFailed: "Decision unavailable. Reload to retry.",
};

export function OrderLookup({ message }: { message?: string }) {
  return (
    <PreviewShell active="receipt">
      <div className={styles.hero}><div><h1>Find an Aevum order</h1></div></div>
      <section className={styles.card}>
        {message && <p role="status">{message}</p>}
        <form action="/order/live" className={styles.lookup}>
          <label htmlFor="ledger-order-id">On-chain order ID</label>
          <input id="ledger-order-id" name="id" placeholder="0x…" required
            pattern="0x[0-9a-fA-F]{64}" maxLength={66} spellCheck={false} autoCapitalize="off" />
          <button className={styles.secondary}>Open order</button>
          <Link href="/order/sample-1042">Open sample receipt</Link>
        </form>
      </section>
    </PreviewShell>
  );
}

export async function LiveOrder({ ledger, orderId, page, snapshotBlock }: {
  ledger: Address; orderId: Hex; page: bigint; snapshotBlock?: bigint;
}) {
  let state;
  try {
    state = await readLedgerOrder(ledger, orderId, page, snapshotBlock);
  } catch {
    return <OrderLookup message="Aevum could not return this order at the requested block. Reload to retry or check the configured deployment address." />;
  }
  if (!state) return <OrderLookup message="No order with that ID exists at the requested block." />;

  const { block, order, session, spent, claims, claimCount } = state;
  const paid = order.buyer !== zeroAddress;
  const remaining = paid ? order.amount - order.refunded : 0n;
  const orderStatus = order.released ? "Settled" : paid ?
    block.timestamp < order.returnsUntil ? "Returns open" : "Ready to settle" :
    block.timestamp < order.payBefore ? "Awaiting payment" : "Payment expired";
  const path = `/order/${orderId}`;
  const isDemo = orderId === demo.order_id && ledger.toLowerCase() === deployment.contract;
  const recordedReturn = findLiveReturn(ledger, orderId, block.number);
  const checkoutPayment = findCheckout(ledger, orderId, block.number)?.transactions.deposit;
  const latestReturn = isDemo && snapshotBlock === undefined ? findLiveReturn(ledger) : undefined;
  const pagePath = (number: bigint) => `${path}?page=${number}&block=${block.number}`;

  return (
    <PreviewShell active="receipt">
      <div className={styles.hero}>
        <div>
          <h1>Order receipt</h1>
          <p><code className={styles.breakable}>{orderId}</code></p>
        </div>
        <span className={styles.localTag}>{snapshotBlock === undefined ? "Live chain read" : "Historical snapshot"}</span>
      </div>
      <section className={styles.snapshot} aria-label="Order balances">
        <div className={styles.snapshotHead}>
          <div><h2>{orderStatus}</h2><span>{date(block.timestamp)}</span></div>
          <div className={styles.actions}>
            <a href={`${links.explorer}/block/${block.number}`}>Block {String(block.number)}</a>
            <a href={isDemo ? deployment.contract_url : addressUrl(ledger)}>Contract</a>
            <Link href="/order/live">Find an order</Link>
          </div>
        </div>
        <dl className={styles.metrics}>
          <div><dt>Deposited</dt><dd>{amount(paid ? order.amount : 0n)} <small>tUSD8</small></dd></div>
          <div><dt>Refunded</dt><dd>{amount(order.refunded)} <small>tUSD8</small></dd></div>
          <div><dt>Held in escrow</dt><dd>{amount(order.released ? 0n : remaining)} <small>tUSD8</small></dd></div>
          <div><dt>Settled</dt><dd>{amount(order.released ? remaining : 0n)} <small>tUSD8</small></dd></div>
        </dl>
        <dl className={styles.orderDetails}>
          <div><dt>Merchant</dt><dd><a href={addressUrl(order.merchant)}>{order.merchant}</a></dd></div>
          {!paid && <div><dt>Order amount</dt><dd>{amount(order.amount)} tUSD8</dd></div>}
          {paid && <div><dt>Refund recipient</dt><dd><a href={addressUrl(order.refundRecipient)}>{order.refundRecipient}</a></dd></div>}
          <div><dt>{paid ? "Returns close" : "Payment due"}</dt><dd>{date(paid ? order.returnsUntil : order.payBefore)}</dd></div>
        </dl>
        {checkoutPayment && <p className={styles.readNote}>
          <a href={txUrl(checkoutPayment.tx_hash)}>Payment link transaction · {checkoutPayment.event}</a>
          {" · "}{checkoutPayment.gas_used.toLocaleString("en-US")} gas
        </p>}
      </section>
      {recordedReturn && <RecordedReturn run={recordedReturn} block={snapshotBlock} />}
      <div className={styles.columns}>
        <section className={styles.card}>
          <div className={styles.sectionHead}><h2>Refund decisions</h2>
            {snapshotBlock !== undefined && <Link href={path} prefetch={false}>View latest</Link>}
          </div>
          <p className={styles.readNote}>Claim status and contract eligibility at this block. Eligible refunds still require a successful token transfer.</p>
          {claimCount === 0n ? <p>No claims registered.</p> :
            claims.length === 0 ? <p>No claims on this page. <Link href={pagePath(1n)}>Open first page</Link></p> :
            <ul className={styles.claims}>{claims.map((claim) => (
              <li key={claim.claimId}>
                <strong>{amount(claim.amount)} tUSD8</strong>
                <span>{claim.executed ? "Refund completed" : claim.decision === "InactiveSession" && session.revoked
                  ? "Session revoked"
                  : decisionLabels[claim.decision ?? ""] ?? "Decision unavailable"}</span>
                <code className={styles.breakable}>{claim.claimId}</code>
              </li>
            ))}</ul>}
          {claimCount > 20n && <div className={styles.actions}>
            {page > 1n && <Link href={pagePath(page - 1n)}>Previous claims</Link>}
            {page * 20n < claimCount && <Link href={pagePath(page + 1n)}>Next claims</Link>}
          </div>}
        </section>
        <section className={styles.card}>
          <div className={styles.sectionHead}><h2>Merchant policy</h2><span>{policyStatus(state)}</span></div>
          <MerchantPolicyDetails session={session} spent={spent} />
        </section>
      </div>
      {isDemo && <>
        <AgentDecisionLog block={block.number} />
        {snapshotBlock === undefined && !recordedReturn && (latestReturn
          ? <RecordedReturn run={latestReturn} linkOrder />
          : <ReturnReview />)}
        <LiveEvidence />
      </>}
    </PreviewShell>
  );
}
