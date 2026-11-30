"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Maximize2, Minimize2, RefreshCw, X } from "lucide-react";

import { ApiError, api } from "@/lib/api";
import { currentMonthKey } from "@/lib/format";
import { historyTo } from "@/lib/goalPlans";
import { goalFlows } from "@/lib/movements";
import { useNewDesign } from "@/lib/useNewDesign";
import { useSummaryExpanded } from "@/lib/useSummaryExpanded";
import { useAuth } from "@/context/AuthContext";
import { CurrencyProvider } from "@/context/CurrencyContext";
import type {
  BudgetStatusList,
  CardPaymentsList,
  CreditCardStatusList,
  Goal,
  GoalMonthlyHistory,
  GoalPlanStatusList,
  GoalContributionsList,
  Recurring,
  SpendingSummary,
  SummaryPeriod,
  Transaction,
  UserProfile,
} from "@/lib/types";

import { Spinner } from "@/components/ui/Spinner";
import { MovementsList } from "./MovementsList";
import { SummaryContent, type SummaryContentProps } from "./SummaryContent";
import { SummaryContentV2 } from "./summary/SummaryContentV2";

type DashboardView = "resumen" | "movimientos";

const VIEWS: { value: DashboardView; label: string }[] = [
  { value: "resumen", label: "Resumen" },
  { value: "movimientos", label: "Movimientos" },
];

const PERIODS: { value: SummaryPeriod; label: string }[] = [
  { value: "este_mes", label: "Este mes" },
  { value: "mes_pasado", label: "Mes pasado" },
  { value: "todo", label: "Todo" },
];

/** The last `count` months as { value: "YYYY-MM", label: "Agosto de 2026" } for the picker. */
function buildMonthOptions(count: number): { value: string; label: string }[] {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat("es", { month: "long", year: "numeric" });
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const value = currentMonthKey(d);
    const label = fmt.format(d);
    return { value, label: label.charAt(0).toUpperCase() + label.slice(1) };
  });
}

const MONTH_OPTIONS = buildMonthOptions(12);

interface DashboardPanelProps {
  open: boolean;
  onClose: () => void;
  /** Bump this to force a refetch (e.g. after a chat turn changes data). */
  refreshKey?: number;
}

export function DashboardPanel({ open, onClose, refreshKey = 0 }: DashboardPanelProps) {
  const { token } = useAuth();
  // ?nuevo=1: the redesigned summary and 44px touch targets (off by default).
  const newDesign = useNewDesign();
  const touch = newDesign ? " min-h-11" : "";
  const [expanded, toggleExpanded] = useSummaryExpanded();
  const [period, setPeriod] = useState<string>("este_mes");
  const [view, setView] = useState<DashboardView>("resumen");
  const [summary, setSummary] = useState<SpendingSummary | null>(null);
  const [movements, setMovements] = useState<Transaction[]>([]);
  // Expenses that IMPACT this period's budget (by=budget_date), not just what
  // was bought in it — a credit charge can be bought one month and paid (and
  // thus budgeted) another. Only fetched alongside budgetStatus (este_mes).
  const [budgetTransactions, setBudgetTransactions] = useState<Transaction[]>([]);
  const [budget, setBudget] = useState<BudgetStatusList | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [cards, setCards] = useState<CreditCardStatusList | null>(null);
  const [payments, setPayments] = useState<CardPaymentsList | null>(null);
  const [contributions, setContributions] =
    useState<GoalContributionsList | null>(null);
  const [planStatus, setPlanStatus] = useState<GoalPlanStatusList | null>(null);
  const [goalHistory, setGoalHistory] = useState<GoalMonthlyHistory | null>(null);
  const [surplus, setSurplus] = useState(0);
  const [recurring, setRecurring] = useState<Recurring[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Same rule as the month picker: the current month is the live "Este mes" view.
  const selectMonth = useCallback((value: string) => {
    setPeriod(value === currentMonthKey() ? "este_mes" : value);
  }, []);

  // Gross goal flows of the selected period, from the same contributions list
  // the Movimientos view shows (so both views always agree).
  const goalFlow = useMemo(
    () => goalFlows(contributions?.contributions ?? []),
    [contributions],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Budgets are current-period, so only fetch them for the "este_mes" view.
      // Cards are reconstructed for the selected month (deuda/disponible/pago at
      // that month-end); goals likewise show their cumulative progress up to that
      // month-end. Both load in every view.
      const [
        summaryData,
        movementsData,
        budgetData,
        budgetTransactionsData,
        profileData,
        goalsData,
        cardsData,
        paymentsData,
        contributionsData,
        surplusData,
        recurringData,
        planData,
        historyData,
      ] = await Promise.all([
        api.spendingSummary(period, token),
        api.transactions(period, token),
        period === "este_mes" ? api.budgetStatus(token) : Promise.resolve(null),
        // Only meaningful alongside budgetStatus (also este_mes-only): expenses
        // that impact this period's BUDGET, not just what was bought in it.
        period === "este_mes"
          ? api.transactions(period, token, "budget_date")
          : Promise.resolve(null),
        api.profile(token),
        api.goals(period, token),
        api.cardsStatus(period, token),
        api.cardPayments(period, token),
        api.goalContributions(period, token),
        api.excedente(period, token),
        // Recurrentes are the same regardless of the selected period.
        api.recurring(token),
        // The monthly plan block is optional: a failure here must not break the
        // rest of the panel, so it degrades to "no plan block".
        // 'todo' has no plan (the backend answers an empty list), so skip the call.
        period === "todo"
          ? Promise.resolve(null)
          : api.goalPlanStatus(period, token).catch(() => null),
        api.goalMonthly(4, historyTo(period), token).catch(() => null),
      ]);
      setSummary(summaryData);
      setMovements(movementsData.transactions);
      setBudget(budgetData);
      setBudgetTransactions(budgetTransactionsData?.transactions ?? []);
      setProfile(profileData);
      setGoals(goalsData.goals);
      setCards(cardsData);
      setPayments(paymentsData);
      setContributions(contributionsData);
      setSurplus(Number(surplusData.accumulated_surplus ?? 0));
      setRecurring(recurringData.recurring);
      setPlanStatus(planData);
      setGoalHistory(historyData);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "No se pudieron cargar los datos. Inténtalo de nuevo.";
      setError(message);
      setSummary(null);
      setMovements([]);
      setBudget(null);
      setBudgetTransactions([]);
      setProfile(null);
      setGoals([]);
      setCards(null);
      setPayments(null);
      setContributions(null);
      setSurplus(0);
      setRecurring([]);
      setPlanStatus(null);
      setGoalHistory(null);
    } finally {
      setLoading(false);
    }
  }, [period, token]);

  // Refetch when opened, when the period changes, and when refreshKey bumps
  // (a chat turn may have registered a transaction) — but only while open.
  useEffect(() => {
    if (open) void load();
  }, [open, load, refreshKey]);

  // Desktop only (xl+): the user can widen the panel while looking at the summary.
  const canExpand = newDesign && view === "resumen";
  const wide = canExpand && expanded;
  const summaryProps: Omit<SummaryContentProps, "summary"> = {
    budget,
    budgetTransactions,
    profile,
    goals,
    goalSaved: goalFlow.saved,
    goalWithdrawn: goalFlow.withdrawn,
    accumulatedSurplus: surplus,
    cards,
    payments,
    transactions: movements,
    recurring,
    period,
    planStatus,
    goalHistory,
    onSelectMonth: selectMonth,
  };

  return (
    <CurrencyProvider currency={profile?.currency ?? "COP"}>
      {/* Backdrop (mobile / tablet) */}
      <div
        className={`fixed inset-0 z-20 bg-ink/40 transition-opacity lg:hidden ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={onClose}
        aria-hidden
      />

      {/* Below lg: a fixed drawer sliding over the chat (with the backdrop above).
          lg+: an in-flow column that shrinks the chat when open and collapses to
          zero width when closed — so the chat and the panel never overlap. */}
      <aside
        className={`fixed inset-y-0 right-0 z-30 flex w-full max-w-md flex-col overflow-hidden border-l border-line bg-canvas shadow-xl transition-[transform,width,opacity,visibility] duration-300 lg:static lg:z-auto lg:translate-x-0 lg:shrink-0 lg:shadow-none ${
          open
            ? `visible translate-x-0 lg:w-[28rem] lg:opacity-100${
                wide ? " xl:w-[44rem] xl:max-w-none 2xl:w-[56rem]" : ""
              }`
            : "invisible translate-x-full lg:w-0 lg:border-l-0 lg:opacity-0"
        }`}
        aria-label="Resumen financiero"
        aria-hidden={!open}
      >
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-base font-semibold text-ink">Resumen</h2>
          <div className="flex items-center gap-1">
            {canExpand && (
              <button
                type="button"
                onClick={toggleExpanded}
                aria-pressed={expanded}
                aria-label="Ampliar resumen"
                title={expanded ? "Reducir resumen" : "Ampliar resumen"}
                className="hidden h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-slate-100 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 xl:inline-flex"
              >
                {expanded ? (
                  <Minimize2 className="h-5 w-5" aria-hidden />
                ) : (
                  <Maximize2 className="h-5 w-5" aria-hidden />
                )}
              </button>
            )}
            <button
              onClick={() => void load()}
              disabled={loading}
              className={`inline-flex ${newDesign ? "h-11 w-11" : "h-9 w-9"} items-center justify-center rounded-lg text-muted transition-colors hover:bg-slate-100 hover:text-ink disabled:opacity-50`}
              aria-label="Actualizar resumen"
            >
              <RefreshCw
                className={`h-5 w-5 ${loading ? "animate-spin" : ""}`}
                aria-hidden
              />
            </button>
            <button
              onClick={onClose}
              className={`inline-flex ${newDesign ? "h-11 w-11" : "h-9 w-9"} items-center justify-center rounded-lg text-muted transition-colors hover:bg-slate-100 hover:text-ink`}
              aria-label="Cerrar resumen"
            >
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>
        </header>

        <div
          className="flex gap-1 px-5 pt-4"
          role="group"
          aria-label="Vista del panel"
        >
          {VIEWS.map((v) => (
            <button
              key={v.value}
              aria-pressed={view === v.value}
              onClick={() => setView(v.value)}
              className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors${touch} ${
                view === v.value
                  ? "bg-ink text-white"
                  : "bg-slate-100 text-muted hover:text-ink"
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>

        <div className="flex gap-1 px-5 pt-3">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              aria-pressed={period === p.value}
              onClick={() => setPeriod(p.value)}
              className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors${touch} ${
                period === p.value
                  ? "bg-brand-600 text-white"
                  : "bg-slate-100 text-muted hover:text-ink"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="px-5 pt-2">
          <label htmlFor="month-picker" className="sr-only">
            Elegir un mes
          </label>
          <select
            id="month-picker"
            value={MONTH_OPTIONS.some((m) => m.value === period) ? period : ""}
            onChange={(e) => {
              const { value } = e.target;
              // The current month behaves like the "Este mes" tab (live view).
              if (value) selectMonth(value);
            }}
            className={`w-full rounded-lg border px-3 py-1.5 text-sm transition-colors${touch} ${
              MONTH_OPTIONS.some((m) => m.value === period)
                ? "border-brand-400 bg-brand-50 font-medium text-brand-700"
                : "border-line bg-surface text-muted"
            }`}
          >
            <option value="">O elige un mes…</option>
            {MONTH_OPTIONS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="flex justify-center py-16 text-muted">
              <Spinner className="h-6 w-6" />
            </div>
          ) : error ? (
            <div className="rounded-xl border border-line bg-surface p-4 text-sm text-muted">
              <p>{error}</p>
              <button
                onClick={() => void load()}
                className="mt-3 text-sm font-medium text-brand-600 hover:underline"
              >
                Reintentar
              </button>
            </div>
          ) : view === "movimientos" ? (
            <MovementsList
              transactions={movements}
              cards={cards}
              payments={payments}
              contributions={contributions}
              goalSpendingFrom={summary?.goal_spending_from}
            />
          ) : summary ? (
            newDesign ? (
              <SummaryContentV2 {...summaryProps} summary={summary} twoColumns={wide} />
            ) : (
              <SummaryContent {...summaryProps} summary={summary} />
            )
          ) : null}
        </div>
      </aside>
    </CurrencyProvider>
  );
}
