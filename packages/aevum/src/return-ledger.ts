import {
  isAddressEqual, parseAbi, parseSignature, zeroAddress,
  type Account, type Address, type Hex, type PublicClient, type WalletClient,
} from "viem";
import { checkoutTypedData } from "./eip3009";

/** Public reads, signed entry points and preview errors from ReturnLedger.sol. */
export const returnLedgerAbi = parseAbi([
  "function token() view returns (address)",
  "function getOrder(bytes32 orderId) view returns ((address merchant, address buyer, address refundRecipient, uint256 amount, uint256 payBefore, uint256 returnWindow, uint256 returnsUntil, uint256 refunded, bool released))",
  "function getClaim(bytes32 orderId, bytes32 claimId) view returns ((uint256 amount, bool executed))",
  "function getClaimIds(bytes32 orderId, uint256 offset) view returns (bytes32[] ids, uint256 total)",
  "function getSession(address merchant) view returns ((address key, uint256 epoch, uint256 expiresAt, uint256 perClaimCap, uint256 dailyCap, bool revoked))",
  "function getDailySpent(address merchant) view returns (uint256)",
  "function previewRefund(bytes32 orderId, bytes32 claimId, uint256 sessionEpoch) view returns (uint8)",
  "function authorizationNonce(bytes32 orderId, address refundRecipient) view returns (bytes32)",
  "function payWithAuthorization(bytes32 orderId, address buyer, address refundRecipient, (uint256 validAfter, uint256 validBefore, uint8 v, bytes32 r, bytes32 s) authorization)",
  "function requestRefundWithSignature(bytes32 orderId, bytes32 claimId, uint256 amount, uint256 validBefore, bytes signature)",
  "error UnknownOrder()",
  "error NotPaid()",
  "error ReturnsClosed()",
  "error WrongSessionKey()",
  "error WrongSessionEpoch()",
  "error InactiveSession()",
  "error InvalidSessionKey()",
]);

export const refundDecisions = [
  "Executed", "UnknownClaim", "AlreadyRefunded", "InsufficientEscrow", "PerClaimLimit", "DailyLimit",
] as const;

const refundClaimTypes = {
  RefundClaim: [
    { name: "orderId", type: "bytes32" },
    { name: "claimId", type: "bytes32" },
    { name: "amount", type: "uint256" },
    { name: "refundRecipient", type: "address" },
    { name: "validBefore", type: "uint256" },
  ],
} as const;

function accountAddress(account: Account | Address): Address {
  return typeof account === "string" ? account : account.address;
}

/** Signs the exact order amount and selected refund recipient. Returns the relay call arguments. */
export async function signPaymentAuthorization({
  client, wallet, account, ledger, orderId, refundRecipient, validBefore,
}: {
  client: PublicClient;
  wallet: WalletClient;
  account: Account | Address;
  ledger: Address;
  orderId: Hex;
  refundRecipient: Address;
  validBefore: bigint;
}) {
  const contract = { address: ledger, abi: returnLedgerAbi } as const;
  const [chainId, token, order, nonce, block] = await Promise.all([
    client.getChainId(),
    client.readContract({ ...contract, functionName: "token" }),
    client.readContract({ ...contract, functionName: "getOrder", args: [orderId] }),
    client.readContract({ ...contract, functionName: "authorizationNonce", args: [orderId, refundRecipient] }),
    client.getBlock(),
  ]);
  if (order.merchant === zeroAddress || order.buyer !== zeroAddress ||
      validBefore <= block.timestamp || validBefore > order.payBefore) {
    throw new Error("Order is unavailable for the requested authorization window.");
  }
  if (refundRecipient === zeroAddress || isAddressEqual(refundRecipient, ledger)) {
    throw new Error("Choose a valid refund recipient.");
  }
  const buyer = accountAddress(account);
  const validAfter = 0n;
  const signature = await wallet.signTypedData({
    account,
    ...checkoutTypedData(chainId, token, { from: buyer, to: ledger, value: order.amount, validAfter, validBefore, nonce }),
  });
  const { r, s, yParity } = parseSignature(signature);
  return [orderId, buyer, refundRecipient, { validAfter, validBefore, v: 27 + yParity, r, s }] as const;
}

/** Signs a claim for the order's stored recipient. Returns the relay call arguments. */
export async function signRefundClaim({
  client, wallet, account, ledger, orderId, claimId, amount, validBefore,
}: {
  client: PublicClient;
  wallet: WalletClient;
  account: Account | Address;
  ledger: Address;
  orderId: Hex;
  claimId: Hex;
  amount: bigint;
  validBefore: bigint;
}) {
  const [chainId, order, block] = await Promise.all([
    client.getChainId(),
    client.readContract({ address: ledger, abi: returnLedgerAbi, functionName: "getOrder", args: [orderId] }),
    client.getBlock(),
  ]);
  if (order.buyer === zeroAddress || !isAddressEqual(order.buyer, accountAddress(account)) ||
      validBefore <= block.timestamp || validBefore > order.returnsUntil ||
      amount <= 0n || amount > order.amount - order.refunded || /^0x0{64}$/i.test(claimId)) {
    throw new Error("The requested claim does not fit this order.");
  }
  const signature = await wallet.signTypedData({
    account,
    domain: { name: "Return Ledger", version: "3", chainId, verifyingContract: ledger },
    types: refundClaimTypes,
    primaryType: "RefundClaim",
    message: { orderId, claimId, amount, refundRecipient: order.refundRecipient, validBefore },
  });
  return [orderId, claimId, amount, validBefore, signature] as const;
}

/** eth_call with a public sender address. Contract errors preserve the on-chain authorization reason. */
export async function previewRefund(
  client: PublicClient,
  { ledger, orderId, claimId, sessionKey, epoch, blockNumber }: {
    ledger: Address; orderId: Hex; claimId: Hex; sessionKey: Address; epoch: bigint; blockNumber?: bigint;
  },
) {
  const decision = await client.readContract({
    address: ledger, abi: returnLedgerAbi, functionName: "previewRefund",
    args: [orderId, claimId, epoch], account: sessionKey, blockNumber,
  });
  const name = refundDecisions[decision];
  if (name === undefined) throw new Error("Unexpected Return Ledger refund decision.");
  return name;
}
