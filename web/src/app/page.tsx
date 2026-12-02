import type { Metadata } from "next";
import { LedgerPreview } from "@/components/return-ledger/LedgerPreview";

export const metadata: Metadata = { title: "Return Ledger" };

export default function Home() {
  return <LedgerPreview />;
}
