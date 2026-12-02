import Link from "next/link";
import type { ReactNode } from "react";
import { receiptPath } from "./sample";
import styles from "./preview.module.css";

export function PreviewShell({
  active,
  children,
}: {
  active: "demo" | "merchant" | "receipt";
  children: ReactNode;
}) {
  return (
    <div className={styles.canvas}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link className={styles.brand} href="/">
            <span className={styles.brandMark} aria-hidden="true"><i /><i /><i /></span>
            Return Ledger
          </Link>
          <nav className={styles.nav} aria-label="Return Ledger">
            <Link href="/" aria-current={active === "demo" ? "page" : undefined}>Demo</Link>
            <Link href="/merchant" prefetch={false} aria-current={active === "merchant" ? "page" : undefined}>Merchant</Link>
            <Link href={receiptPath} aria-current={active === "receipt" ? "page" : undefined}>Receipt</Link>
          </nav>
          <span className={styles.network}><i aria-hidden="true" /> Aevum · Testnet</span>
        </div>
      </header>
      <main className={styles.main}>{children}</main>
      <footer className={styles.footer}>
        <span>Return Ledger</span>
        <span>QDay Aevum Testnet · Chain 44005</span>
      </footer>
    </div>
  );
}
