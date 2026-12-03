import { aevumTestnet, returnLedgerAbi, signPaymentAuthorization } from "@aevum-kit/aevum";
import type { Address, Hex } from "viem";

type Buyer = Omit<Parameters<typeof signPaymentAuthorization>[0], "orderId">;

export function paymentLink(origin: string, orderId: Hex) {
  return new URL(`/order/${orderId}`, origin).href;
}

export async function prepareLinkedPayment(url: string, buyer: Buyer, merchant: Address) {
  const orderId = new URL(url).pathname.match(/^\/order\/(0x[0-9a-f]{64})$/i)?.[1] as Hex | undefined;
  if (!orderId || await buyer.client.getChainId() !== aevumTestnet.id) throw new Error("Expected an Aevum order link.");
  const contract = { address: buyer.ledger, abi: returnLedgerAbi } as const;
  const order = await buyer.client.readContract({ ...contract, functionName: "getOrder", args: [orderId] });
  if (order.merchant.toLowerCase() !== merchant.toLowerCase()) throw new Error("Unexpected order merchant.");
  const args = await signPaymentAuthorization({ ...buyer, orderId });
  return { ...contract, functionName: "payWithAuthorization", args } as const;
}
