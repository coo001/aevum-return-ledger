import entries from "../../../evidence/live-returns.json";

type LiveTransaction = {
  block: number;
  tx_hash: string;
  event: string;
  moved_tusd8: string;
};

export type LiveReturn = {
  run_id: string;
  chain_id: number;
  contract: string;
  order_id: string;
  order_path: string;
  deposit_units: number;
  claim_units: number;
  intake: { ordered_sku: string; returned_sku: string; damage_evidence: string };
  decision: { route: string; reason: string };
  result: { outcome: string; block: number; policy_reason: string | null };
  transactions: Record<string, LiveTransaction | undefined>;
};

const liveReturns: readonly LiveReturn[] = [...entries].reverse();

export function findLiveReturn(ledger: string, orderId?: string, block?: bigint) {
  return liveReturns.find((entry) =>
    entry.chain_id === 44005 && entry.contract.toLowerCase() === ledger.toLowerCase() &&
    (orderId === undefined || entry.order_id === orderId) &&
    (block === undefined || BigInt(entry.result.block) <= block)
  );
}
