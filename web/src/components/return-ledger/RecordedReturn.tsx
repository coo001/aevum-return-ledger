import Link from "next/link";
import { txUrl } from "@aevum-kit/aevum";
import type { LiveReturn } from "@/lib/live-returns";
import { tokenAmount } from "./MerchantPolicy";
import styles from "./preview.module.css";

const outcomes: Record<string, string> = {
  refunded: "Automatic refund executed",
  held_for_merchant: "Held for merchant review",
  held_by_policy: "Held by contract policy",
  rejected_intake: "Rejected at intake",
  rejected_by_contract: "Rejected by the contract",
};

const actions = [
  ["deposit", "Deposit"],
  ["register_claim", "Signed claim registered"],
  ["execute_refund", "Refund attempt"],
] as const;

export function RecordedReturn({ run, linkOrder = false }: { run: LiveReturn; linkOrder?: boolean }) {
  const { intake, decision, result, transactions } = run;
  return (
    <section id="return-review" className={styles.evidence} aria-labelledby="return-review-title">
      <div className={styles.sectionHead}>
        <h2 id="return-review-title">Agent return review</h2>
        <span>Recorded Aevum execution</span>
      </div>
      <p className={styles.readNote}>The operator used a demo intake case. The linked receipts record actual Aevum transactions.</p>
      <dl className={styles.reviewInputs}>
        <div><dt>Ordered SKU</dt><dd>{intake.ordered_sku}</dd></div>
        <div><dt>Returned SKU</dt><dd>{intake.returned_sku}</dd></div>
        <div><dt>Damage evidence</dt><dd>{intake.damage_evidence === "documented" ? "Documented in demo intake" : "Missing"}</dd></div>
        <div><dt>Proposed refund</dt><dd>{tokenAmount(BigInt(run.claim_units))} tUSD8</dd></div>
      </dl>
      <div className={styles.decision}>
        <span className={styles.pill} data-tone={result.outcome === "refunded" ? "good" : "warn"}>
          {outcomes[result.outcome] ?? result.outcome}
        </span>
        <p>{decision.reason}{result.policy_reason && result.policy_reason !== "Executed" && ` Policy: ${result.policy_reason}.`}</p>
      </div>
      {linkOrder && <Link href={run.order_path} prefetch={false}>Open this return’s order receipt</Link>}
      <ol className={styles.decisionList} aria-label="Return transactions">
        {actions.map(([id, label]) => {
          const transaction = transactions[id];
          if (!transaction) return null;
          return (
            <li key={id}>
              <div className={styles.sectionHead}>
                <a href={txUrl(transaction.tx_hash)}>{label} · {transaction.event}</a>
                <span>Block {transaction.block} · {transaction.moved_tusd8} tUSD8 moved</span>
              </div>
              <code className={styles.breakable}>{transaction.tx_hash}</code>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
