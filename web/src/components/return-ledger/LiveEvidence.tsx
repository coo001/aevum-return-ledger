import Link from "next/link";
import { links } from "@aevum-kit/aevum";
import { demo, demoCsvPath, demoTransactions, deployment, verification } from "@/lib/live-demo";
import { findCheckout, findLiveReturn } from "@/lib/live-returns";
import styles from "./preview.module.css";

const integers = new Intl.NumberFormat("en-US");
const finality = verification.finality_recheck;

export function LiveEvidence({ showOrderLink = false }: { showOrderLink?: boolean }) {
  const recordedReturn = showOrderLink ? findLiveReturn(deployment.contract) : undefined;
  const checkout = showOrderLink ? findCheckout(deployment.contract) : undefined;
  return (
    <section className={styles.evidence} aria-labelledby="live-evidence-title">
      <div className={styles.snapshotHead}>
        <div><h2 id="live-evidence-title">Aevum testnet evidence</h2><span>{demo.run_id}</span></div>
        <div className={styles.actions}>
          {showOrderLink && <>
            <Link className={styles.primary} href="/merchant" prefetch={false}>Try live merchant policy</Link>
            <Link className={styles.secondary} href={demo.order_path} prefetch={false}>Open on-chain order</Link>
            {recordedReturn && <Link className={styles.secondary} href={`${recordedReturn.order_path}#return-review`}
              prefetch={false}>Open recorded Aevum return review</Link>}
            {checkout && <Link className={styles.secondary} href={checkout.order_path}
              prefetch={false}>Open payment link receipt</Link>}
          </>}
          <a className={styles.secondary} href={deployment.contract_url}>Verified contract</a>
          <a className={styles.secondary} href={demoCsvPath}>Download receipt CSV</a>
        </div>
      </div>
      <div className={styles.tableScroll} role="region" aria-label="Demo receipt measurements" tabIndex={0}>
        <table className={styles.evidenceTable}>
          <thead>
            <tr><th scope="col">Transaction</th><th scope="col">tUSD8 moved</th><th scope="col">Gas used</th>
              <th scope="col">To receipt (s)</th><th scope="col">Included block</th><th scope="col">Order state</th></tr>
          </thead>
          <tbody>
            {demoTransactions.map((tx) => (
              <tr key={tx.tx_hash}>
                <th scope="row"><a href={tx.tx_url}>{tx.label}</a></th>
                <td>{Number(tx.moved_tusd8).toFixed(2)}</td>
                <td>{integers.format(tx.gas_used)}</td>
                <td>{tx.submitted_to_receipt_seconds.toFixed(2)}</td>
                <td>{integers.format(tx.block)}</td>
                <td><Link href={tx.snapshot_path} prefetch={false} aria-label={`Order after ${tx.label.toLowerCase()}`}>Snapshot</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.readNote}>
        <Link href={demo.transactions.register_auto_claim.snapshot_path} prefetch={false}>Order before the automatic refund</Link>
      </p>
      <p className={styles.readNote}>
        RPC finalized block at {finality.observed_at_utc.slice(11, 19)} UTC on {finality.observed_at_utc.slice(0, 10)}{" "}
        was <a href={`${links.explorer}/block/${finality.finalized_block}`}>{integers.format(finality.finalized_block)}</a>.
        {" "}Settlement finality was {finality.settlement_finalized ? "observed" : "pending"} at that check.
        {" "}<a href={verification.explorer_api_url}>Blockscout source verification</a>
      </p>
    </section>
  );
}
