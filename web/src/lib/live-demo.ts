import deployment from "../../../evidence/deployment-0x39da16012651c453b34703a416053f03cfd9f472.json";
import demo from "../../../evidence/demo-live-20261202-a.json";
import verification from "../../../evidence/verification-live-20261202-a.json";

const actions = [
  ["01_deposit", "Deposit"],
  ["02_auto_refund", "Automatic refund"],
  ["03_daily_limit_denial", "Daily cap denial"],
  ["04_duplicate_denial", "Duplicate denial"],
  ["05_manual_refund", "Merchant approval"],
  ["06_revoke_policy", "Revoke session"],
  ["07_settlement", "Settlement"],
] as const;

export const demoTransactions = actions.map(([id, label]) => ({
  label,
  ...demo.transactions[id],
}));

export const demoCsvPath = "/evidence/demo-live-20261202-a.csv";
export { demo, deployment, verification };
