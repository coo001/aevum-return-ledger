export const sampleOrder = "sample-1042";
export const receiptPath = `/order/${sampleOrder}`;
export const tokenAddress = "0x456569838f1d43009A91ebA4263147Afd7233483";
export const dayCap = 30;
export const claimCap = 25;
export const deposit = 120;

export const sampleEvents = [
  {
    step: "Deposit",
    title: "Payment held for returns",
    actor: "Buyer signed · Relayer submitted",
    description: "The buyer signs a tUSD8 authorization for 1.20 and confirms the fixed refund address. The relayer covers gas.",
    state: "Deposited",
    amount: deposit,
    tone: "neutral",
  },
  {
    step: "Auto refund",
    title: "First refund sent",
    actor: "Buyer signed · Agent executed",
    description: "The buyer signs claim R-01 for 0.20. The agent checks the returned item and uses 0.20 of the merchant’s daily allowance.",
    state: "Refunded",
    amount: 20,
    tone: "good",
  },
  {
    step: "Daily cap",
    title: "Second claim exceeds the daily cap",
    actor: "Agent · Claim R-02",
    description: "A 0.15 refund fits the 0.25 per-claim limit. With only 0.10 left in the merchant’s daily allowance, it goes to the merchant for review.",
    state: "Denied",
    amount: 0,
    tone: "warn",
  },
  {
    step: "Duplicate",
    title: "Duplicate claim ignored",
    actor: "Agent · Claim R-01",
    description: "The contract finds the first claim already paid. It records the decision and moves 0.00 tUSD8.",
    state: "Denied",
    amount: 0,
    tone: "warn",
  },
  {
    step: "Review",
    title: "Merchant approves the second refund",
    actor: "Merchant · Claim R-02",
    description: "The merchant sends 0.15 to the fixed refund address. This manual approval leaves the agent’s daily usage at 0.20.",
    state: "Refunded",
    amount: 15,
    tone: "good",
  },
  {
    step: "Revoke",
    title: "Agent policy revoked",
    actor: "Merchant · All shop orders",
    description: "One revocation stops the agent across this merchant’s orders. A later execution attempt is refused during preflight.",
    state: "Revoked",
    amount: 0,
    tone: "neutral",
  },
  {
    step: "Settle",
    title: "Net proceeds released",
    actor: "Return window closed",
    description: "Once the return window closes, the merchant receives 0.85. The same receipt shows 0.35 refunded and the full 1.20 reconciled.",
    state: "Settled",
    amount: 85,
    tone: "good",
  },
] as const;

export function amount(value: number) {
  return (value / 100).toFixed(2);
}
