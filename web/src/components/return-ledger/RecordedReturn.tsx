import Link from "next/link";
import { txUrl } from "@aevum-kit/aevum";
import { comparableReturns, type LiveReturn } from "@/lib/live-returns";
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
  ["approve_refund", "Merchant approval"],
  ["release", "Settlement"],
] as const;

function outcomeLabel(run: LiveReturn, approved: boolean) {
  return approved ? "Held, then approved by merchant" : outcomes[run.result.outcome] ?? run.result.outcome;
}

export function RecordedReturn({ run, block, linkOrder = false }: {
  run: LiveReturn; block?: bigint; linkOrder?: boolean;
}) {
  const { intake, decision, result } = run;
  const visible = (action: string) => {
    const transaction = run.transactions[action];
    return transaction && (block === undefined || BigInt(transaction.block) <= block) ? transaction : undefined;
  };
  const approved = Boolean(visible("approve_refund"));
  const comparison = block === undefined ? comparableReturns(run.contract) : [];

  return (
    <section id="return-review" className={styles.evidence} aria-labelledby="return-review-title">
      <div className={styles.sectionHead}>
        <h2 id="return-review-title">Agent return review</h2>
        <span>Recorded Aevum execution</span>
      </div>
      <p className={styles.readNote}>The operator used a demo intake case. The linked receipts record actual Aevum transactions.</p>
      {comparison.length > 1 && (
        <div className={styles.tableScroll} role="region" aria-label="Recorded return comparison" tabIndex={0}>
          <table className={styles.evidenceTable}>
            <thead><tr><th scope="col">Intake</th><th scope="col">Order outcome</th><th scope="col">Settlement</th></tr></thead>
            <tbody>{comparison.map((entry) => {
              const { approve_refund, release } = entry.transactions;
              return (
                <tr key={entry.run_id}>
                  <th scope="row"><Link href={`${entry.order_path}#return-review`} prefetch={false}>
                    {entry.decision.route === "auto" ? "Documented damage" :
                      entry.decision.route === "hold" ? "Missing evidence" : "SKU mismatch"}
                  </Link></th>
                  <td>{outcomeLabel(entry, Boolean(approve_refund))}
                    {entry.zero_claims_at_block !== undefined && " · zero claims recorded"}</td>
                  <td>{release
                    ? <a href={txUrl(release.tx_hash)}>{release.moved_tusd8} tUSD8 · escrow 0</a>
                    : "Pending"}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}
      <dl className={styles.reviewInputs}>
        <div><dt>Ordered SKU</dt><dd>{intake.ordered_sku}</dd></div>
        <div><dt>Returned SKU</dt><dd>{intake.returned_sku}</dd></div>
        <div><dt>Damage evidence</dt><dd>{intake.damage_evidence === "documented" ? "Documented in demo intake" : "Missing"}</dd></div>
        {decision.route !== "reject" && <div><dt>Proposed refund</dt><dd>{tokenAmount(BigInt(run.claim_units))} tUSD8</dd></div>}
      </dl>
      <div className={styles.decision}>
        <span className={styles.pill} data-tone={result.outcome === "refunded" || approved ? "good" : "warn"}>
          {outcomeLabel(run, approved)}
        </span>
        <p>{decision.reason}{result.policy_reason && result.policy_reason !== "Executed" && ` Policy: ${result.policy_reason}.`}</p>
      </div>
      {linkOrder && <Link href={run.order_path} prefetch={false}>Open this return’s order receipt</Link>}
      <ol className={styles.decisionList} aria-label="Return transactions">
        {actions.map(([id, label]) => {
          const transaction = visible(id);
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
