import type { Metadata } from "next";
import { MerchantPreview } from "@/components/return-ledger/MerchantPreview";

export const metadata: Metadata = { title: "Merchant policy" };

export default function Merchant() {
  return <MerchantPreview />;
}
