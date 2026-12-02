import { formatUnits, zeroAddress } from "viem";
import { addressUrl, TUSD8_DECIMALS } from "@aevum-kit/aevum";
import type { readMerchantPolicy } from "@/lib/return-ledger";
import styles from "./preview.module.css";

type PolicyRead = Awaited<ReturnType<typeof readMerchantPolicy>>;

const UTC = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC", dateStyle: "medium", timeStyle: "medium",
});

export function utcDate(seconds: bigint) {
  if (seconds === 0n) return "—";
  const timestamp = new Date(Number(seconds) * 1000);
  return Number.isNaN(timestamp.getTime()) ? `Unix time ${seconds}` : `${UTC.format(timestamp)} UTC`;
}

export function tokenAmount(units: bigint) {
  return formatUnits(units, TUSD8_DECIMALS);
}

export function policyStatus({ block, session }: PolicyRead) {
  if (session.key === zeroAddress) return "No session";
  if (session.revoked) return "Revoked";
  return block.timestamp >= session.expiresAt ? "Expired" : "Active";
}

export function MerchantPolicyDetails({ session, spent }: Pick<PolicyRead, "session" | "spent">) {
  if (session.key === zeroAddress) return <p className={styles.readNote}>No session is registered at this block.</p>;

  return (
    <dl className={styles.orderDetails}>
      <div><dt>Per-claim cap</dt><dd>{tokenAmount(session.perClaimCap)} tUSD8</dd></div>
      <div><dt>Daily usage (UTC)</dt><dd>{tokenAmount(spent)} / {tokenAmount(session.dailyCap)} tUSD8</dd></div>
      <div><dt>Generation</dt><dd>{String(session.epoch)}</dd></div>
      <div><dt>Expires</dt><dd>{utcDate(session.expiresAt)}</dd></div>
      <div><dt>Session address</dt><dd><a href={addressUrl(session.key)}>{session.key}</a></dd></div>
    </dl>
  );
}
