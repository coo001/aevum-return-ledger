import Link from "next/link";
import { demo } from "@/lib/live-demo";
import styles from "./preview.module.css";

const decisions = [
  {
    title: "Automatic refund",
    inputs: "Buyer-signed 0.20 tUSD8 claim, open return window, active session, and 0.00 used today.",
    reason: "0.20 fits the 0.25 per-claim cap and the 0.30 daily cap. The ledger refunded the fixed recipient.",
    claim: demo.claim_ids[0],
    tx: demo.transactions["02_auto_refund"],
  },
  {
    title: "Refused by daily cap",
    inputs: "Buyer-signed 0.15 tUSD8 claim, 0.20 used today, and a 0.30 daily cap.",
    reason: "0.20 + 0.15 exceeds 0.30. Automatic execution moved zero tokens. The merchant later approved the claim.",
    claim: demo.claim_ids[1],
    tx: demo.transactions["03_daily_limit_denial"],
  },
  {
    title: "Duplicate refused",
    inputs: "The first 0.20 tUSD8 claim ID submitted again after its refund.",
    reason: "The claim had already been executed. Repeating it moved zero tokens.",
    claim: demo.claim_ids[0],
    tx: demo.transactions["04_duplicate_denial"],
  },
];

export function AgentDecisionLog({ block }: { block: bigint }) {
  const entries = decisions.filter(({ tx }) => BigInt(tx.block) <= block);
  if (entries.length === 0) return null;

  return (
    <section id="agent-decisions" className={styles.evidence} aria-labelledby="agent-decisions-title">
      <h2 id="agent-decisions-title">Agent decision log</h2>
      <p className={styles.readNote}>The Aevum run journal records these agent attempts. The ledger applied the signed claim and merchant policy.</p>
      <ol className={styles.decisionList}>
        {entries.map(({ title, inputs, reason, claim, tx }) => (
          <li key={tx.tx_hash}>
            <h3>{title}</h3>
            <dl>
              <div><dt>Inputs</dt><dd>{inputs}</dd></div>
              <div><dt>Reason</dt><dd>{reason}</dd></div>
            </dl>
            <div className={styles.actions}>
              <Link href={tx.snapshot_path} prefetch={false}>Block {tx.block}</Link>
              <a href={tx.tx_url}>{tx.event} · {tx.decision}</a>
            </div>
            <details><summary>Claim ID</summary><code className={styles.breakable}>{claim}</code></details>
          </li>
        ))}
      </ol>
    </section>
  );
}
