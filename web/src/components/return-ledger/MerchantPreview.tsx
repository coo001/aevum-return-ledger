"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { PreviewShell } from "./PreviewShell";
import { amount, claimCap, dayCap, receiptPath } from "./sample";
import styles from "./preview.module.css";

export function MerchantPreview() {
  const [policy, setPolicy] = useState({ perClaim: claimCap, daily: dayCap, epoch: 1, revoked: false });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function applyPolicy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const perClaim = Math.round(Number(form.get("perClaim")) * 100);
    const daily = Math.round(Number(form.get("daily")) * 100);
    if (perClaim > daily) {
      setError("The per-claim limit must be within the daily allowance.");
      setMessage("");
      return;
    }
    setError("");
    setPolicy((previous) => ({ perClaim, daily, epoch: previous.epoch + 1, revoked: false }));
    setMessage("Preview policy applied to all sample merchant orders.");
  }

  return (
    <PreviewShell active="merchant">
      <div className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>Merchant controls</p>
          <h1>One policy for every order.</h1>
          <p>Set the agent’s refund allowance and revoke its authority across the whole shop.</p>
        </div>
        <span className={styles.localTag}>Local simulation</span>
      </div>
      <div className={styles.columns}>
        <section className={styles.card} aria-labelledby="draft-title">
          <div className={styles.sectionHead}><h2 id="draft-title">Policy draft</h2><span>tUSD8</span></div>
          <form className={styles.policyForm} onSubmit={applyPolicy}>
            <div className={styles.formFields}>
              <label>Per-claim limit
                <input name="perClaim" type="number" required min="0.01" max="1000000" step="0.01" defaultValue={amount(claimCap)} />
              </label>
              <label>Daily allowance
                <input name="daily" type="number" required min="0.01" max="1000000" step="0.01" defaultValue={amount(dayCap)} />
              </label>
            </div>
            <p className={styles.formHint}>Set a limit for each automatic refund and another for all automatic refunds on a UTC day.</p>
            {error && <p className={styles.formError} role="alert">{error}</p>}
            <div className={styles.actions}>
              <button className={styles.primary} type="submit">Apply preview policy</button>
              <button
                className={styles.secondary}
                type="button"
                disabled={policy.revoked}
                onClick={() => {
                  setError("");
                  setPolicy((previous) => ({ ...previous, revoked: true }));
                  setMessage("Preview agent authority revoked across all sample merchant orders.");
                }}
              >
                Revoke agent
              </button>
            </div>
            {message && <p className={styles.formHint} role="status">{message}</p>}
          </form>
        </section>
        <aside className={styles.side}>
          <section className={styles.policy} aria-labelledby="live-policy">
            <div className={styles.sectionHead}>
              <h2 id="live-policy">Current preview policy</h2>
              <span className={styles.policyState}>{policy.revoked ? "Revoked" : "Active"}</span>
            </div>
            <dl className={styles.policyLimits}>
              <div><dt>Per claim</dt><dd>{amount(policy.perClaim)} tUSD8</dd></div>
              <div><dt>Daily allowance</dt><dd>{amount(policy.daily)} tUSD8</dd></div>
              <div><dt>Policy epoch</dt><dd>{policy.epoch}</dd></div>
            </dl>
          </section>
          <section className={styles.card}>
            <h2>Sample order</h2>
            <p className={styles.formHint}>Open the fixed sample to see how a limit denial appears on a buyer’s receipt.</p>
            <Link className={styles.secondary} href={`${receiptPath}?step=2`}>Open sample receipt</Link>
          </section>
        </aside>
      </div>
      <p className={styles.disclosure}>Policy changes apply to this browser preview. The sample receipt uses its original policy.</p>
    </PreviewShell>
  );
}
