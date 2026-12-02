import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAddress, isAddress, type Hex } from "viem";
import { LedgerPreview } from "@/components/return-ledger/LedgerPreview";
import { LiveOrder, OrderLookup } from "@/components/return-ledger/LiveOrder";
import { sampleOrder } from "@/components/return-ledger/sample";

export const metadata: Metadata = { title: "Order receipt" };

function isOrderId(value: unknown): value is Hex {
  return typeof value === "string" && /^0x[0-9a-f]{64}$/i.test(value);
}

export default async function Order({
  params,
  searchParams,
}: {
  params: Promise<{ orderId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { orderId } = await params;
  const { step, id, page, block } = await searchParams;
  if (orderId === sampleOrder) {
    const parsed = typeof step === "string" && /^[0-6]$/.test(step) ? Number(step) : 6;
    return <LedgerPreview receipt initialStep={parsed} />;
  }
  if (orderId === "live") {
    if (isOrderId(id)) redirect(`/order/${id.toLowerCase()}`);
    return <OrderLookup message={id ? "Enter a 32-byte order ID." : undefined} />;
  }
  if (!isOrderId(orderId)) return <OrderLookup message="Enter a 32-byte order ID." />;

  const address = process.env.RETURN_LEDGER_ADDRESS?.trim();
  if (!address || !isAddress(address)) return <OrderLookup message="The Aevum Return Ledger deployment address has not been configured." />;
  if (block !== undefined && (typeof block !== "string" || !/^\d{1,18}$/.test(block))) {
    return <OrderLookup message="Enter a valid block number or open the order without a block." />;
  }
  const pageNumber = typeof page === "string" && /^[1-9]\d{0,15}$/.test(page) ? BigInt(page) : 1n;
  return <LiveOrder ledger={getAddress(address)} orderId={orderId.toLowerCase() as Hex}
    page={pageNumber} snapshotBlock={block === undefined ? undefined : BigInt(block)} />;
}
