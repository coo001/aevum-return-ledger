import type { Metadata } from "next";
import Link from "next/link";
import { getAddress, isAddress, isAddressEqual } from "viem";
import { addressUrl, links } from "@aevum-kit/aevum";
import { MerchantPolicyDetails, policyStatus, utcDate } from "@/components/return-ledger/MerchantPolicy";
import { PreviewShell } from "@/components/return-ledger/PreviewShell";
import styles from "@/components/return-ledger/preview.module.css";
import { demo, deployment } from "@/lib/live-demo";
import { readMerchantPolicy } from "@/lib/return-ledger";

export const metadata: Metadata = { title: "Merchant policy" };

const demoMerchant = getAddress(demo.preflight.roles.merchant.address);

export default async function Merchant({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { address, block } = await searchParams;
  const input = address ?? demoMerchant;
  const ledger = process.env.RETURN_LEDGER_ADDRESS?.trim();
  let state;
  let message;

  if (typeof input !== "string" || !isAddress(input)) {
    message = "Enter a valid Aevum merchant address.";
  } else if (block !== undefined && (typeof block !== "string" || !/^\d{1,18}$/.test(block))) {
    message = "Enter a valid block number or load the latest policy.";
  } else if (!ledger || !isAddress(ledger)) {
    message = "The Aevum Return Ledger deployment address has not been configured.";
  } else {
    try {
      state = await readMerchantPolicy(ledger, input, block === undefined ? undefined : BigInt(block));
    } catch {
      message = "Aevum could not return the policy at this block. Reload to retry or read the latest policy.";
    }
  }

  const latestPath = typeof input === "string" && isAddress(input) && !isAddressEqual(input, demoMerchant)
    ? `/merchant?address=${input}` : "/merchant";
  const isDemo = ledger?.toLowerCase() === deployment.contract && latestPath === "/merchant" &&
    typeof input === "string" && isAddress(input);
  const activeBlock = demo.transactions.register_auto_claim.block;
  const revokedBlock = demo.transactions["06_revoke_policy"].block;

  return (
    <PreviewShell active="merchant">
      <div className={styles.hero}>
        <div><h1>Merchant policy</h1><p>Read the refund session and its UTC-day usage on Aevum. No wallet required.</p></div>
        <span className={styles.localTag}>{block === undefined ? "Live chain read" : "Historical snapshot"}</span>
      </div>
      {state && ledger && typeof input === "string" && (
        <section className={styles.snapshot} aria-label="On-chain policy">
          <div className={styles.snapshotHead}>
            <div><h2>{policyStatus(state)}</h2><span>{utcDate(state.block.timestamp)}</span></div>
            <div className={styles.actions}>
              <a href={`${links.explorer}/block/${state.block.number}`}>Block {String(state.block.number)}</a>
              <a href={isDemo ? deployment.contract_url : addressUrl(ledger)}>Contract</a>
            </div>
          </div>
          <p className={styles.readNote}>Merchant <a className={styles.breakable} href={addressUrl(input)}>{input}</a></p>
          <MerchantPolicyDetails session={state.session} spent={state.spent} />
        </section>
      )}
      <section className={styles.card} aria-label="Look up a policy">
        {message && <p role="status">{message}</p>}
        <form action="/merchant" className={styles.lookup}>
          <label htmlFor="merchant-address">Merchant address</label>
          <input id="merchant-address" name="address" defaultValue={typeof input === "string" ? input : ""}
            pattern="0x[0-9a-fA-F]{40}" maxLength={42} required spellCheck={false} autoCapitalize="off" />
          <button className={styles.secondary}>Read latest policy</button>
        </form>
        <div className={styles.actions}>
          {block !== undefined && <Link className={styles.secondary} href={latestPath} prefetch={false}>View latest</Link>}
          {isDemo ? <>
            <Link className={styles.secondary} href={`/merchant?block=${activeBlock}`} prefetch={false}>At automatic refund review</Link>
            <Link className={styles.secondary} href={`/merchant?block=${revokedBlock}`} prefetch={false}>After revocation</Link>
            <Link className={styles.secondary} href={demo.order_path} prefetch={false}>Open on-chain order</Link>
          </> : <Link className={styles.secondary} href="/merchant" prefetch={false}>Open demo merchant</Link>}
        </div>
      </section>
    </PreviewShell>
  );
}
