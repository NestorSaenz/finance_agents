import { pctOf, type BudgetIncomeShare } from "@/lib/budgets";

/** What the user has committed for the month (topes + planned saving) against the
 *  income. It is what they PROPOSED, not what they spent. */
export interface Committed {
  /** Σ monthly category topes (the overall tope is never added). */
  topes: number;
  /** The month's effective planned goal saving. */
  metas: number;
  total: number;
  topesPct: number;
  metasPct: number;
  totalPct: number;
  /** Income not assigned to either (>= 0). */
  libre: number;
  /** How much the total exceeds the income (> 0 only when it does, else 0). */
  exceso: number;
  /** The overall tope, shown apart from the total. */
  overall: BudgetIncomeShare["overall"];
}

/**
 * Topes + plan as a share of the base income. null without a usable income, or when
 * there is nothing committed. Takes the figures already computed (topes share and the
 * effective plan from `summaryFigures`); nothing is recalculated from raw data.
 */
export function committedOfMonth(
  topesShare: BudgetIncomeShare | null,
  plannedSaving: number,
  income: number | null | undefined,
): Committed | null {
  if (income == null || !Number.isFinite(income) || income <= 0) return null;
  const topes = topesShare?.categoryTotal ?? 0;
  const metas = Number.isFinite(plannedSaving) && plannedSaving > 0 ? plannedSaving : 0;
  if (topes <= 0 && metas <= 0) return null;
  const total = topes + metas;
  return {
    topes,
    metas,
    total,
    topesPct: pctOf(topes, income),
    metasPct: pctOf(metas, income),
    totalPct: pctOf(total, income),
    libre: Math.max(0, income - total),
    exceso: Math.max(0, total - income),
    overall: topesShare?.overall ?? null,
  };
}
