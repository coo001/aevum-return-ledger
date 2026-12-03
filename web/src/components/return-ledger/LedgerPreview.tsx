"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { PreviewShell } from "./PreviewShell";
import { amount, claimCap, dayCap, deposit, receiptPath, sampleEvents, sampleOrder, tokenAddress } from "./sample";
import styles from "./preview.module.css";

const lastStep = sampleEvents.length - 1;

export function LedgerPreview({ receipt = false, initialStep = 2, evidence }: {
  receipt?: boolean;
  initialStep?: number;
  evidence?: ReactNode;
}) {
  const [step, setStep] = useState(initialStep);
  const [copyStatus, setCopyStatus] = useState("");
  const current = sampleEvents[step];
  const executed = sampleEvents.slice(0, step + 1);
  const totalRefunded = executed.reduce((total, event) => total + (event.state === "Refunded" ? event.amount : 0), 0);
  const spent = step >= 1 ? sampleEvents[1].amount : 0;
  const settlement = step === lastStep ? sampleEvents[lastStep].amount : 0;
  const held = deposit - totalRefunded - settlement;
  const revoked = step >= 5;

  function exportCsv() {
    const rows = [
      ["record", "chain_id", "token", "order_id", "action", "status", "moved_tusd8", "actor", "block", "tx_hash", "log_index"],
      ...executed.map((event) => [
        "synthetic", "44005", tokenAddress, sampleOrder, event.step, event.state, amount(event.amount), event.actor, "", "", "",
      ]),
    ];
    const csv = rows.map((row) => row.map((cell) => '"' + cell.replaceAll('"', '""') + '"').join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const download = document.createElement("a");
    download.href = url;
    download.download = `return-ledger-${sampleOrder}.csv`;
    document.body.appendChild(download);
    download.click();
    download.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copyReceipt() {
    const url = new URL(receiptPath, window.location.origin);
    url.searchParams.set("step", String(step));
    try {
      await navigator.clipboard.writeText(url.href);
      setCopyStatus("Receipt link copied.");
    } catch {
      setCopyStatus("Open the receipt and copy its address from your browser.");
    }
  }

  return (
    <PreviewShell active={receipt ? "receipt" : "demo"}>
      <div className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>Stablecoin returns</p>
          <h1>{receipt ? "Order RL-1042" : "From payment to settlement."}</h1>
          <p>{receipt
            ? "A public receipt for the payment, each refund decision, and the merchant’s final proceeds."
            : "Follow one tUSD8 order through refundable escrow, agent decisions, and net settlement."}</p>
        </div>
        {receipt && <span className={styles.localTag}>Local simulation</span>}
      </div>

      {evidence}
      <details className={styles.evidence} open={receipt || undefined}>
        <summary className={styles.walkthroughSummary}>Synthetic walkthrough</summary>
        <section className={styles.snapshot} aria-label="Order balances">
          <div className={styles.snapshotHead}>
            <div><h2>Order RL-1042</h2><span>Synthetic walkthrough</span></div>
            <div className={styles.actions}>
              {receipt
                ? <button className={styles.secondary} type="button" onClick={copyReceipt}>Copy receipt link</button>
                : <Link className={styles.secondary} href={`${receiptPath}?step=${step}`}>Open receipt</Link>}
              <button className={styles.secondary} type="button" onClick={exportCsv}>Export CSV</button>
              <Link className={styles.secondary} href="/order/live">Find an Aevum order</Link>
            </div>
          </div>
          {copyStatus && <p role="status" className={styles.copyStatus}>{copyStatus}</p>}
          <dl className={styles.metrics}>
            <div><dt>Deposited</dt><dd>{amount(deposit)} <small>tUSD8</small></dd></div>
            <div><dt>Refunded</dt><dd>{amount(totalRefunded)} <small>tUSD8</small></dd></div>
            <div><dt>Held in escrow</dt><dd>{amount(held)} <small>tUSD8</small></dd></div>
            <div><dt>Settled</dt><dd>{amount(settlement)} <small>tUSD8</small></dd></div>
          </dl>
          <div className={styles.allocation} aria-hidden="true">
            <i style={{ flex: totalRefunded }} /><i style={{ flex: held }} /><i style={{ flex: settlement }} />
          </div>
        </section>

        <div className={styles.columns}>
          <section className={styles.card} aria-labelledby="activity-title">
            <div className={styles.sectionHead}><h2 id="activity-title">Order activity</h2><span>Step {step + 1} of {sampleEvents.length}</span></div>
            <ol className={styles.steps}>
              {sampleEvents.map((event, index) => (
                <li key={event.step}>
                  <button
                    type="button"
                    aria-current={index === step ? "step" : undefined}
                    onClick={() => { setStep(index); setCopyStatus(""); }}
                  >
                    {event.step}
                  </button>
                </li>
              ))}
            </ol>

            <div className={styles.decision} aria-live="polite">
              <span className={styles.pill} data-tone={current.tone}>{current.state}</span>
              <h3>{current.title}</h3>
              <p>{current.description}</p>
            </div>
            <ul className={styles.history} aria-label="Activity through this step">
              {[...executed].reverse().map((event) => (
                <li key={event.step}>
                  <span className={styles.historyDot} data-tone={event.tone} aria-hidden="true" />
                  <span><strong>{event.title}</strong><small>{event.actor}</small></span>
                  <span className={styles.historyAmount}>{amount(event.amount)} <small>tUSD8</small></span>
                </li>
              ))}
            </ul>
            <div className={styles.activityActions}>
              <button className={styles.primary} type="button" onClick={() => {
                setStep(step === lastStep ? 0 : step + 1);
                setCopyStatus("");
              }}>
                {step === lastStep ? "Replay order" : "Next decision"}
              </button>
            </div>
          </section>

          <aside className={styles.side}>
            <section className={styles.policy} aria-labelledby="policy-title">
              <div className={styles.sectionHead}>
                <h2 id="policy-title">Merchant policy</h2>
                <span className={styles.policyState}>{revoked ? "Revoked" : "Active"}</span>
              </div>
              <p>One policy covers the merchant’s orders. Daily usage resets at 00:00 UTC.</p>
              <dl className={styles.policyLimits}>
                <div><dt>Per claim</dt><dd>{amount(claimCap)} tUSD8</dd></div>
                <div><dt>Daily allowance</dt><dd>{amount(dayCap)} tUSD8</dd></div>
              </dl>
              <div className={styles.usageLabel}><span>Used today</span><strong>{amount(spent)} / {amount(dayCap)}</strong></div>
              <meter min={0} max={dayCap} value={spent} aria-label="Merchant daily refund usage" />
              <Link href="/merchant" prefetch={false}>View on-chain merchant policy</Link>
            </section>

            <section className={styles.card} aria-labelledby="signatures-title">
              <h2 id="signatures-title">Buyer signatures</h2>
              <dl className={styles.signatures}>
                <div><dt>Payment</dt><dd>EIP-3009 authorization</dd></div>
                <div><dt>Refund claim</dt><dd>EIP-712 signature</dd></div>
                <div><dt>Gas payer</dt><dd>Merchant’s relayer</dd></div>
              </dl>
            </section>
          </aside>
        </div>

        <p className={styles.disclosure}>This walkthrough uses synthetic events. The CSV identifies the sample and leaves block, transaction, and log references empty.</p>
      </details>
    </PreviewShell>
  );
}
