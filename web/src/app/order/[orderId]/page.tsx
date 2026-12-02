import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LedgerPreview } from "@/components/return-ledger/LedgerPreview";
import { sampleOrder } from "@/components/return-ledger/sample";

export const metadata: Metadata = { title: "Order receipt" };

export default async function Order({
  params,
  searchParams,
}: {
  params: Promise<{ orderId: string }>;
  searchParams: Promise<{ step?: string | string[] }>;
}) {
  const { orderId } = await params;
  if (orderId !== sampleOrder) notFound();

  const { step } = await searchParams;
  const parsed = typeof step === "string" && /^[0-6]$/.test(step) ? Number(step) : 6;
  return <LedgerPreview receipt initialStep={parsed} />;
}
