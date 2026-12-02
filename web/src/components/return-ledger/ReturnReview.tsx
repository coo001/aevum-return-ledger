"use client";

import { useState } from "react";
import styles from "./preview.module.css";

const examples = [
  { label: "Damaged item", ordered: "Mug", returned: "Mug", reason: "Arrived cracked", evidence: "Damage documented" },
  { label: "Missing evidence", ordered: "Bowl", returned: "Bowl", reason: "Arrived chipped", evidence: "Photo missing" },
  { label: "Wrong item", ordered: "Mug", returned: "Plate", reason: "Arrived cracked", evidence: "Damage documented" },
] as const;

function reviewReturn(input: (typeof examples)[number]) {
  if (input.ordered !== input.returned) return {
    outcome: "Reject request", reason: "The returned item does not match the order.", tone: "warn",
  };
  if (input.evidence === "Photo missing") return {
    outcome: "Send to merchant review", reason: "The item matches, but the damage evidence is missing.", tone: "warn",
  };
  return {
    outcome: "Recommend automatic refund",
    reason: "The item matches the order and the intake record documents damage. Contract policy still governs execution.",
    tone: "good",
  };
}

export function ReturnReview() {
  const [selected, setSelected] = useState<number>(0);
  const input = examples[selected];
  const result = reviewReturn(input);

  return (
    <section id="return-review" className={styles.evidence} aria-labelledby="return-review-title">
      <div className={styles.sectionHead}>
        <h2 id="return-review-title">Try an agent return review</h2>
        <span>Synthetic intake</span>
      </div>
      <p className={styles.readNote}>Choose an example to run the intake rules in your browser.</p>
      <div className={styles.actions} role="group" aria-label="Return examples">
        {examples.map(({ label }, index) => (
          <button className={styles.secondary} key={label} type="button" aria-pressed={selected === index}
            onClick={() => setSelected(index)}>{label}</button>
        ))}
      </div>
      <dl className={styles.reviewInputs}>
        <div><dt>Ordered</dt><dd>{input.ordered}</dd></div>
        <div><dt>Returned</dt><dd>{input.returned}</dd></div>
        <div><dt>Reason</dt><dd>{input.reason}</dd></div>
        <div><dt>Evidence summary</dt><dd>{input.evidence}</dd></div>
      </dl>
      <div className={styles.decision} aria-live="polite">
        <span className={styles.pill} data-tone={result.tone}>{result.outcome}</span>
        <p>{result.reason}</p>
      </div>
    </section>
  );
}
