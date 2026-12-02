import type { Metadata } from "next";
import { LedgerPreview } from "@/components/return-ledger/LedgerPreview";
import { LiveEvidence } from "@/components/return-ledger/LiveEvidence";

export const metadata: Metadata = { title: "Return Ledger" };

export default function Home() {
  return <LedgerPreview evidence={<LiveEvidence showOrderLink />} />;
}
