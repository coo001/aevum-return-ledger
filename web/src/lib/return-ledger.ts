import {
  BaseError, ContractFunctionRevertedError, createPublicClient, http, isAddressEqual, zeroAddress,
  type Address, type Hex,
} from "viem";
import { aevumTestnet, previewRefund, returnLedgerAbi, TUSD8_ADDRESS } from "@aevum-kit/aevum";

const client = createPublicClient({ chain: aevumTestnet, transport: http(undefined, { timeout: 8_000, retryCount: 1 }) });

async function ledgerAtBlock(ledger: Address, snapshotBlock?: bigint) {
  const block = await client.getBlock(snapshotBlock === undefined ? { blockTag: "latest" } : { blockNumber: snapshotBlock });
  const contract = { address: ledger, abi: returnLedgerAbi, blockNumber: block.number } as const;
  return { block, contract };
}

type LedgerBlock = Awaited<ReturnType<typeof ledgerAtBlock>>["contract"];

async function requireLedgerToken(contract: LedgerBlock) {
  const token = await client.readContract({ ...contract, functionName: "token" });
  if (!isAddressEqual(token, TUSD8_ADDRESS)) throw new Error("Unexpected token for Aevum Return Ledger.");
}

async function readPolicy(contract: LedgerBlock, merchant: Address) {
  const [session, spent] = await Promise.all([
    client.readContract({ ...contract, functionName: "getSession", args: [merchant] }),
    client.readContract({ ...contract, functionName: "getDailySpent", args: [merchant] }),
  ]);
  return { session, spent };
}

export async function readMerchantPolicy(ledger: Address, merchant: Address, snapshotBlock?: bigint) {
  const { block, contract } = await ledgerAtBlock(ledger, snapshotBlock);
  const [policy] = await Promise.all([readPolicy(contract, merchant), requireLedgerToken(contract)]);
  return { block, ...policy };
}

export async function readLedgerOrder(ledger: Address, orderId: Hex, page: bigint, snapshotBlock?: bigint) {
  const { block, contract } = await ledgerAtBlock(ledger, snapshotBlock);
  const [order] = await Promise.all([
    client.readContract({ ...contract, functionName: "getOrder", args: [orderId] }),
    requireLedgerToken(contract),
  ]);
  if (order.merchant === zeroAddress) return null;

  const [{ session, spent }, [claimIds, claimCount]] = await Promise.all([
    readPolicy(contract, order.merchant),
    client.readContract({ ...contract, functionName: "getClaimIds", args: [orderId, (page - 1n) * 20n] }),
  ]);
  const claims = await Promise.all(claimIds.map(async (claimId) => {
    const claim = await client.readContract({ ...contract, functionName: "getClaim", args: [orderId, claimId] });
    if (claim.executed) return { claimId, ...claim, decision: null };
    if (session.key === zeroAddress) return { claimId, ...claim, decision: "NoSession" };
    try {
      const decision = await previewRefund(client, {
        ledger, orderId, claimId, sessionKey: session.key, epoch: session.epoch, blockNumber: block.number,
      });
      return { claimId, ...claim, decision };
    } catch (error) {
      const reverted = error instanceof BaseError && error.walk(
        (cause) => cause instanceof ContractFunctionRevertedError,
      );
      const reason = reverted instanceof ContractFunctionRevertedError ? reverted.data?.errorName : undefined;
      return { claimId, ...claim, decision: reason ?? "LookupFailed" };
    }
  }));
  return { block, order, session, spent, claims, claimCount };
}
