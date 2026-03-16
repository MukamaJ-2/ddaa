/**
 * Shared budget alert logic - detects when spending exceeds allocated budget per category.
 * Used across BudgetPorts, Transactions, Dashboard, and NotificationsPanel.
 */

const CATEGORY_ALIASES: Record<string, string> = {
  dining: "eating out",
  "eating out": "eating out",
  food: "food",
  groceries: "food",
  shopping: "shopping",
  clothing: "shopping",
  transport: "transport",
  transportation: "transport",
  car: "transport",
  housing: "rent",
  rent: "rent",
  utilities: "utilities",
  tech: "tech",
  smartphone: "tech",
  miscellaneous: "miscellaneous",
  other: "miscellaneous",
};

export function normalizeCategoryForMatch(name: string): string {
  const normalized = name.toLowerCase().trim().replace(/\s+/g, " ");
  return CATEGORY_ALIASES[normalized] ?? normalized;
}

export interface FluxPodLike {
  id: string;
  name: string;
  allocated: number;
  spent: number;
}

export interface TransactionLike {
  category: string;
  amount: number;
  type: string;
}

export interface OverBudgetPod {
  pod: FluxPodLike;
  effectiveSpent: number;
  overBy: number;
}

/**
 * Compute effective spent per pod: pod.spent + sum of expense transactions matching pod category.
 */
export function computeEffectiveSpentByPod(
  pods: FluxPodLike[],
  transactions: TransactionLike[]
): Record<string, number> {
  const categoryTotals: Record<string, number> = {};
  transactions
    .filter((tx) => tx.type === "expense")
    .forEach((tx) => {
      const key = normalizeCategoryForMatch(tx.category);
      categoryTotals[key] = (categoryTotals[key] ?? 0) + Math.abs(tx.amount);
    });

  const out: Record<string, number> = {};
  pods.forEach((pod) => {
    const key = normalizeCategoryForMatch(pod.name);
    const fromTx = categoryTotals[key] ?? 0;
    out[pod.id] = pod.spent + fromTx;
  });
  return out;
}

/**
 * Get pods where effective spent exceeds allocated budget.
 */
export function getOverBudgetPods(
  pods: FluxPodLike[],
  transactions: TransactionLike[]
): OverBudgetPod[] {
  const effectiveSpent = computeEffectiveSpentByPod(pods, transactions);
  const over: OverBudgetPod[] = [];
  pods.forEach((pod) => {
    const spent = effectiveSpent[pod.id] ?? pod.spent;
    if (spent > pod.allocated) {
      over.push({
        pod,
        effectiveSpent: spent,
        overBy: spent - pod.allocated,
      });
    }
  });
  return over;
}

/**
 * Check if adding a specific expense would push a matching pod over budget.
 * Returns the matching over-budget info if so.
 */
export function wouldExceedBudget(
  pods: FluxPodLike[],
  transactions: TransactionLike[],
  newExpense: { category: string; amount: number }
): OverBudgetPod | null {
  const key = normalizeCategoryForMatch(newExpense.category);
  const matchingPod = pods.find((p) => normalizeCategoryForMatch(p.name) === key);
  if (!matchingPod) return null;

  const categoryTotal = transactions
    .filter((tx) => tx.type === "expense" && normalizeCategoryForMatch(tx.category) === key)
    .reduce((sum, tx) => sum + Math.abs(tx.amount), 0);
  const effectiveSpent = matchingPod.spent + categoryTotal + newExpense.amount;
  if (effectiveSpent > matchingPod.allocated) {
    return {
      pod: matchingPod,
      effectiveSpent,
      overBy: effectiveSpent - matchingPod.allocated,
    };
  }
  return null;
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-UG", {
    style: "currency",
    currency: "UGX",
    maximumFractionDigits: 0,
  }).format(amount);
}
