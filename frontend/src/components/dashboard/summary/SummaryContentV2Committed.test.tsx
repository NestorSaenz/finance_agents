import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { formatMoney } from "@/lib/format";
import type {
  BudgetStatusItem,
  BudgetStatusList,
  CreditCardStatusList,
  GoalPlanStatusList,
  SpendingSummary,
  UserProfile,
} from "@/lib/types";

import { SummaryContentV2 } from "./SummaryContentV2";

const money = (v: number) => formatMoney(v).replace(/\s/g, " ");
const norm = (t: string | null | undefined) => (t ?? "").replace(/\s/g, " ");

const summary: SpendingSummary = {
  period: "este_mes",
  total_income: "14350000",
  total_expenses: "1000000",
  balance: "0",
  by_category: [],
  credit_expenses: "0",
  cash_expenses: "1000000",
};
const profile: UserProfile = {
  display_name: null,
  monthly_income: "14350000",
  savings_goal_percentage: null,
  onboarding_completed: true,
  currency: "COP",
  timezone: null,
};
const plan: GoalPlanStatusList = {
  statuses: ["300000", "400000", "500000"].map((a, i) => ({
    goal_id: `g${i}`,
    goal_name: `Meta ${i}`,
    currency: "COP",
    month: "2026-11",
    planned: a,
    effective_planned: a,
    contributed_gross: "0",
    withdrawn: "0",
    remaining: a,
    percentage: 0,
    is_met: false,
    goal_completed: false,
  })),
  total_planned: { COP: "1200000" },
  total_effective_planned: { COP: "1200000" },
  total_saved: { COP: "0" },
  total_withdrawn: { COP: "0" },
};
const tope = (id: string, amount: string, percentage = 0): BudgetStatusItem => ({
  budget: { id, name: id, category: `cat${id}`, amount },
  spent: "0",
  remaining: amount,
  percentage,
  alert_triggered: false,
  period_start: "2026-11-01",
  period_end: "2026-11-30",
});
const budget = (items: BudgetStatusItem[]): BudgetStatusList => ({
  statuses: items,
  total_budgeted: "0",
  total_spent: "0",
});

type Props = React.ComponentProps<typeof SummaryContentV2>;
const base: Props = {
  summary,
  budget: budget([tope("a", "12700353")]),
  budgetTransactions: [],
  profile,
  goals: [],
  goalSaved: 0,
  goalWithdrawn: 0,
  accumulatedSurplus: 0,
  cards: null,
  payments: null,
  transactions: [],
  recurring: [],
  period: "este_mes",
  planStatus: plan,
};

describe("SummaryContentV2 - Comprometido del mes", () => {
  it("Astrid: shows 13.900.353 and 96,9%, with 'Tus topes suman' = 12.700.353", () => {
    render(<SummaryContentV2 {...base} />);
    expect(screen.getByText("Comprometido del mes")).toBeInTheDocument();
    const card = screen.getByText("Comprometido del mes").parentElement as HTMLElement;
    expect(norm(card.textContent)).toContain(money(13900353));
    expect(card.textContent).toContain("96,9%");
    expect(norm(within(card).getByText(/Tus topes suman/).textContent)).toContain(money(12700353));
    // The old "Topes + metas" / "Tus topes suman" lines are not repeated outside the card.
    expect(screen.getAllByText(/Tus topes suman/)).toHaveLength(1);
    expect(screen.queryByText(/Topes \+ metas/)).toBeNull();
  });

  it("order inside the section: Comprometido -> topes -> plan -> historial", () => {
    render(
      <SummaryContentV2
        {...base}
        onSelectMonth={() => {}}
        goalHistory={{
          lines: [
            {
              goal_id: "g0",
              goal_name: "Meta 0",
              currency: "COP",
              month: "2026-11",
              planned: "300000",
              saved: "0",
              withdrawn: "0",
              cumulative: "0",
            },
          ],
        }}
      />,
    );
    const before = (first: Element, second: Element) =>
      Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
    const committed = screen.getByText("Comprometido del mes");
    const topes = screen.getByText("Cata"); // the only tope's row (category "cata")
    const planBlock = screen.getByText("Ahorro planificado del mes", { selector: "p" });
    const history = screen.getByRole("button", { name: /Historial de planes/ });
    expect(before(committed, topes)).toBe(true);
    expect(before(topes, planBlock)).toBe(true);
    expect(before(planBlock, history)).toBe(true);
    expect(document.getElementById("resumen-topes")).not.toBeNull();
  });

  it("lists the 4 topes that need attention first, with a way to see all", async () => {
    const many = Array.from({ length: 9 }, (_, i) => tope(`t${i}`, "1000", i === 8 ? 140 : 10 + i));
    render(<SummaryContentV2 {...base} budget={budget(many)} planStatus={null} />);
    const toggle = screen.getByRole("button", { name: /^Ver los 9 topes/ });
    const rows = () => screen.queryAllByText(/^Catt\d$/);
    expect(rows()).toHaveLength(4);
    // The over one (t8) is among the 4 even though it is last in the list.
    expect(screen.getByText("Catt8")).toBeInTheDocument();
    await userEvent.click(toggle);
    expect(rows()).toHaveLength(9);
  });

  it("without topes loaded (a past month) there is no card: today's plan lines stay, with the note", () => {
    render(<SummaryContentV2 {...base} budget={null} period="mes_pasado" />);
    expect(screen.queryByText("Comprometido del mes")).toBeNull();
    expect(screen.getByText("Los topes se muestran solo para el mes en curso.")).toBeInTheDocument();
    expect(screen.getByText(/Ahorro planificado del mes.+ingreso/)).toBeInTheDocument();
  });

  it("'todo' has no committed card either", () => {
    render(<SummaryContentV2 {...base} budget={null} period="todo" planStatus={null} />);
    expect(screen.queryByText("Comprometido del mes")).toBeNull();
  });

  it("without income there is no committed card (the topes still list)", () => {
    render(
      <SummaryContentV2
        {...base}
        profile={{ ...profile, monthly_income: null }}
        summary={{ ...summary, total_income: "0" }}
      />,
    );
    expect(screen.queryByText("Comprometido del mes")).toBeNull();
    expect(screen.getByText("Cata")).toBeInTheDocument();
  });

  it("cards use the dense rows in the redesign", () => {
    const cards: CreditCardStatusList = {
      cards: [
        {
          card: { id: "c1", name: "Nu", credit_limit: "5000000", cutoff_day: 15, payment_day: 5 },
          cycle_start: "2026-11-16",
          cycle_end: "2026-12-15",
          spent_cycle: "1",
          balance: "100",
          available: "4999900",
          utilization: 1,
          next_payment_date: "2026-12-05",
          statement_start: "2026-10-16",
          statement_end: "2026-11-15",
          statement_amount: "100",
          overdue_amount: null,
        },
      ],
      total_limit: "0",
      total_balance: "0",
      total_available: "0",
    };
    render(<SummaryContentV2 {...base} cards={cards} />);
    expect(screen.getByRole("button", { name: /Ver detalle de Nu/ })).toBeInTheDocument();
  });
});
