import entries from "../../../evidence/live-returns.json";

export type LiveTransaction = {
  block: number;
  tx_hash: string;
  event: string;
  gas_used: number;
  moved_tusd8: string;
};

type LiveRun = {
  run_id: string;
  chain_id: number;
  contract: string;
  order_id: string;
  order_path: string;
  deposit_units: number;
  claim_units: number;
  intake: { ordered_sku: string; returned_sku: string; damage_evidence: string } | null;
  decision?: { route: string; reason: string };
  checkout?: boolean;
  zero_claims_at_block?: number;
  result: { outcome: string; block: number; policy_reason: string | null };
  transactions: Record<string, LiveTransaction | undefined>;
};

export type LiveReturn = LiveRun & {
  intake: NonNullable<LiveRun["intake"]>;
  decision: NonNullable<LiveRun["decision"]>;
};

const liveRuns: readonly LiveRun[] = [...entries].reverse();

function isReturn(run: LiveRun): run is LiveReturn {
  return Boolean(run.intake && run.decision);
}

function matchingRuns(ledger: string, block?: bigint) {
  return liveRuns.filter((run) =>
    run.chain_id === 44005 && run.contract.toLowerCase() === ledger.toLowerCase() &&
    (block === undefined || BigInt(run.result.block) <= block)
  );
}

export function findLiveReturn(ledger: string, orderId?: string, block?: bigint) {
  const runs = matchingRuns(ledger, block).filter(isReturn);
  return orderId === undefined
    ? runs.find((run) => run.decision.route === "auto") ?? runs[0]
    : runs.find((run) => run.order_id === orderId);
}

export function comparableReturns(ledger: string) {
  const runs = matchingRuns(ledger).filter(isReturn);
  return ["auto", "hold", "reject"].flatMap((route) => {
    const run = runs.find((entry) => entry.decision.route === route);
    return run ? [run] : [];
  });
}

export function findCheckout(ledger: string, orderId?: string, block?: bigint) {
  return matchingRuns(ledger, block).find((run) =>
    run.checkout && (orderId === undefined || run.order_id === orderId)
  );
}
