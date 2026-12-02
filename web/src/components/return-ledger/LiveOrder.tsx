import Link from "next/link";
import { formatUnits, zeroAddress, type Address, type Hex } from "viem";
import { addressUrl, links, TUSD8_DECIMALS } from "@aevum-kit/aevum";
import { demo, deployment } from "@/lib/live-demo";
import { readLedgerOrder } from "@/lib/return-ledger";
import { LiveEvidence } from "./LiveEvidence";
import { PreviewShell } from "./PreviewShell";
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

const UTC = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC", dateStyle: "medium", timeStyle: "medium",
});
const date = (seconds: bigint) => seconds > 0n ? `${UTC.format(new Date(Number(seconds) * 1000))} UTC` : "—";
const amount = (units: bigint) => formatUnits(units, TUSD8_DECIMALS);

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
  const policy = session.key === zeroAddress ? "No session" : session.revoked ? "Revoked" :
    block.timestamp >= session.expiresAt ? "Expired" : "Active";
  const orderStatus = order.released ? "Settled" : paid ?
    block.timestamp < order.returnsUntil ? "Returns open" : "Ready to settle" :
    block.timestamp < order.payBefore ? "Awaiting payment" : "Payment expired";
  const path = `/order/${orderId}`;
  const isDemo = orderId === demo.order_id && ledger.toLowerCase() === deployment.contract;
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
          {paid && <div><dt>Refund recipient</dt><dd><a href={addressUrl(order.refundRecipient)}>{order.refundRecipient}</a></dd></div>}
          <div><dt>{paid ? "Returns close" : "Payment due"}</dt><dd>{date(paid ? order.returnsUntil : order.payBefore)}</dd></div>
        </dl>
      </section>
      <div className={styles.columns}>
        <section className={styles.card}>
          <div className={styles.sectionHead}><h2>Refund decisions</h2>
            {snapshotBlock !== undefined && <Link href={path} prefetch={false}>View latest</Link>}
          </div>
          <p className={styles.readNote}>Contract policy at this block. A permitted refund still requires a successful token transfer.</p>
          {claimCount === 0n ? <p>No claims registered.</p> :
            claims.length === 0 ? <p>No claims on this page. <Link href={pagePath(1n)}>Open first page</Link></p> :
            <ul className={styles.claims}>{claims.map((claim) => (
              <li key={claim.claimId}>
                <strong>{amount(claim.amount)} tUSD8</strong>
                <span>{claim.decision === "InactiveSession" && session.revoked
                  ? "Session revoked"
                  : decisionLabels[claim.decision] ?? "Decision unavailable"}</span>
                <code className={styles.breakable}>{claim.claimId}</code>
                {claim.executed && claim.decision !== "AlreadyRefunded" && <small>Refund completed</small>}
              </li>
            ))}</ul>}
          {claimCount > 20n && <div className={styles.actions}>
            {page > 1n && <Link href={pagePath(page - 1n)}>Previous claims</Link>}
            {page * 20n < claimCount && <Link href={pagePath(page + 1n)}>Next claims</Link>}
          </div>}
        </section>
        <section className={styles.card}>
          <div className={styles.sectionHead}><h2>Merchant policy</h2><span>{policy}</span></div>
          {session.key !== zeroAddress && <dl className={styles.orderDetails}>
            <div><dt>Session key</dt><dd><a href={addressUrl(session.key)}>{session.key}</a></dd></div>
            <div><dt>Per-claim cap</dt><dd>{amount(session.perClaimCap)} tUSD8</dd></div>
            <div><dt>Daily usage (UTC)</dt><dd>{amount(spent)} / {amount(session.dailyCap)} tUSD8</dd></div>
            <div><dt>Generation</dt><dd>{String(session.epoch)}</dd></div>
            <div><dt>Expires</dt><dd>{date(session.expiresAt)}</dd></div>
          </dl>}
        </section>
      </div>
      {isDemo && <LiveEvidence />}
    </PreviewShell>
  );
}
