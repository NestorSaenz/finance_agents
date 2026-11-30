import type { BudgetStatusItem } from "@/lib/types";

/** Share of the user's base income that the budgets (topes) occupy. */
export interface BudgetIncomeShare {
  /** Σ monthly CATEGORY budgets (an overall budget is never added to this). */
  categoryTotal: number;
  /** categoryTotal as % of income, rounded to one decimal. */
  totalPct: number;
  /** The monthly overall (category-less) budget, shown apart from the total. */
  overall: { amount: number; pct: number } | null;
  /** % of income per monthly budget id (weekly/yearly budgets have no entry). */
  pctById: Map<string, number>;
}

function isMonthly(s: BudgetStatusItem): boolean {
  // Older payloads may omit period_type; the backend default is monthly.
  return (s.budget.period_type ?? "monthly") === "monthly";
}

/** % of `income`, rounded to one decimal (e.g. 88.5). */
export function pctOf(amount: number, income: number): number {
  return Math.round((amount / income) * 1000) / 10;
}

/**
 * How much of the base monthly income the budgets take up. Returns null when
 * there is no usable income (missing, NaN or <= 0) so callers show nothing.
 * Computed client-side from the statuses — the backend's `total_budgeted` mixes
 * overall, weekly and yearly budgets and would double count.
 */
export function budgetIncomeShare(
  statuses: BudgetStatusItem[],
  income: number | null | undefined,
): BudgetIncomeShare | null {
  if (income == null || !Number.isFinite(income) || income <= 0) return null;

  let categoryTotal = 0;
  let overall: BudgetIncomeShare["overall"] = null;
  const pctById = new Map<string, number>();

  for (const s of statuses) {
    if (!isMonthly(s)) continue;
    const amount = Number(s.budget.amount);
    if (!Number.isFinite(amount)) continue;
    pctById.set(s.budget.id, pctOf(amount, income));
    if (s.budget.category) categoryTotal += amount;
    else overall ??= { amount, pct: pctOf(amount, income) }; // keep the first
  }

  return { categoryTotal, totalPct: pctOf(categoryTotal, income), overall, pctById };
}

/** The month's planned goal saving against the base income. A plan is NOT a
 *  gasto or a tope: this is shown apart from "Tus topes suman". */
export interface PlanIncomeShare {
  planned: number;
  plannedPct: number;
  /** Topes + planned saving (only when there are category topes). */
  combined: { amount: number; pct: number } | null;
  /** True when topes + plan exceed the income but the topes alone do not
   *  (the topes-alone case already has its own note). */
  exceedsIncome: boolean;
}

export function planIncomeShare(
  income: number | null | undefined,
  plannedSaving: number,
  categoryTotal: number,
): PlanIncomeShare | null {
  if (income == null || !Number.isFinite(income) || income <= 0) return null;
  if (!Number.isFinite(plannedSaving) || plannedSaving <= 0) return null;
  const combinedAmount = categoryTotal + plannedSaving;
  const combinedPct = pctOf(combinedAmount, income);
  return {
    planned: plannedSaving,
    plannedPct: pctOf(plannedSaving, income),
    combined: categoryTotal > 0 ? { amount: combinedAmount, pct: combinedPct } : null,
    exceedsIncome: combinedPct > 100 && pctOf(categoryTotal, income) <= 100,
  };
}

/** Topes listed before "Ver los N topes" (the ones that most need attention). */
export const ATTENTION_LIMIT = 4;

export interface BudgetsAttention {
  /** The `n` budgets that most need a look, in display order. */
  shown: BudgetStatusItem[];
  hiddenCount: number;
  /** How many are over their limit (percentage > 100), shown or not. */
  overCount: number;
}

/**
 * Attention order: those already over their limit, then those with the alert
 * triggered, then the highest % used; ties keep a stable order by name. Pure copy.
 */
export function sortByAttention(statuses: BudgetStatusItem[]): BudgetStatusItem[] {
  return [...statuses].sort((a, b) => {
    const over = Number(b.percentage > 100) - Number(a.percentage > 100);
    if (over !== 0) return over;
    const alert = Number(b.alert_triggered) - Number(a.alert_triggered);
    if (alert !== 0) return alert;
    if (b.percentage !== a.percentage) return b.percentage - a.percentage;
    return a.budget.name.localeCompare(b.budget.name, "es");
  });
}

/** The first `n` in attention order, with how many are hidden and how many are over. */
export function budgetsNeedingAttention(
  statuses: BudgetStatusItem[],
  n: number = ATTENTION_LIMIT,
): BudgetsAttention {
  const ordered = sortByAttention(statuses);
  const limit = Math.max(0, n);
  return {
    shown: ordered.slice(0, limit),
    hiddenCount: Math.max(0, ordered.length - limit),
    overCount: ordered.filter((s) => s.percentage > 100).length,
  };
}
