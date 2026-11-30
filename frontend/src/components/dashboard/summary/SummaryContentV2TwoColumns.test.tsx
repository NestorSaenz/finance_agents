import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type {
  BudgetStatusList,
  CreditCardStatusList,
  SpendingSummary,
  UserProfile,
} from "@/lib/types";

import { SummaryContentV2 } from "./SummaryContentV2";

const summary: SpendingSummary = {
  period: "este_mes",
  total_income: "10000000",
  total_expenses: "1000000",
  balance: "0",
  by_category: [],
  credit_expenses: "0",
  cash_expenses: "1000000",
};
const profile: UserProfile = {
  display_name: null,
  monthly_income: "10000000",
  savings_goal_percentage: null,
  onboarding_completed: true,
  currency: "COP",
  timezone: null,
};
const budget: BudgetStatusList = {
  statuses: [
    {
      budget: { id: "a", name: "a", category: "mercado", amount: "1000000" },
      spent: "0",
      remaining: "1000000",
      percentage: 0,
      alert_triggered: false,
      period_start: "2026-11-01",
      period_end: "2026-11-30",
    },
  ],
  total_budgeted: "0",
  total_spent: "0",
};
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

type Props = React.ComponentProps<typeof SummaryContentV2>;
const base: Props = {
  summary,
  budget,
  budgetTransactions: [],
  profile,
  goals: [{ id: "g", name: "Japón", target_amount: "8000000", current_amount: "1", status: "active" }],
  goalSaved: 0,
  goalWithdrawn: 0,
  accumulatedSurplus: 1000,
  cards,
  payments: null,
  transactions: [],
  recurring: [],
  period: "este_mes",
};

const before = (first: Element, second: Element) =>
  Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

/** Section anchors in DOM (reading) order. */
const anchors = () =>
  ["resumen-flujo", "resumen-topes", "resumen-metas", "resumen-tarjetas"].map(
    (id) => document.getElementById(id) as HTMLElement,
  );

describe("SummaryContentV2 twoColumns", () => {
  it("shows both column headings and a 2-column grid from xl", () => {
    const { container } = render(<SummaryContentV2 {...base} twoColumns />);
    const left = screen.getByText("Tu mes hasta hoy");
    const right = screen.getByText("Tu plan del mes");
    expect(left.tagName).toBe("H3");
    expect(right.tagName).toBe("H3");
    for (const heading of [left, right]) {
      expect(heading.className).toContain("hidden");
      expect(heading.className).toContain("xl:block");
    }
    const grid = container.querySelector(".xl\\:grid-cols-2") as HTMLElement;
    expect(grid).not.toBeNull();
    expect(grid.className).toContain("xl:grid");
    expect(grid.className).toContain("xl:items-start");
    // Columns can shrink so long names truncate.
    for (const column of Array.from(grid.children)) expect(column.className).toContain("min-w-0");
  });

  it("DOM order is reading order: flujo, excedente | topes, metas, tarjetas (no CSS order)", () => {
    const { container } = render(<SummaryContentV2 {...base} twoColumns />);
    const [flujo, topes, metas, tarjetas] = anchors();
    expect(before(flujo, topes)).toBe(true);
    expect(before(topes, metas)).toBe(true);
    expect(before(metas, tarjetas)).toBe(true);
    const grid = container.querySelector(".xl\\:grid-cols-2") as HTMLElement;
    const [leftCol, rightCol] = Array.from(grid.children);
    expect(leftCol.contains(flujo)).toBe(true);
    expect(leftCol.textContent).toContain("Excedente acumulado");
    for (const section of [topes, metas, tarjetas]) expect(rightCol.contains(section)).toBe(true);
    expect(container.innerHTML).not.toMatch(/\border-/);
  });

  it("the lead card and the chips stay full width above the grid; 'Más detalles' below it", () => {
    const { container } = render(<SummaryContentV2 {...base} twoColumns />);
    const grid = container.querySelector(".xl\\:grid-cols-2") as HTMLElement;
    const hero = screen.getByRole("region", { name: "Cifra principal del resumen" });
    const chips = screen.getByRole("navigation", { name: "Ir a una sección" });
    const more = screen.getByRole("button", { name: "Más detalles" });
    expect(before(hero, chips)).toBe(true);
    expect(before(chips, grid)).toBe(true);
    expect(before(grid, more)).toBe(true);
    expect(grid.contains(hero) || grid.contains(chips) || grid.contains(more)).toBe(false);
  });

  it("section ids and chips are unchanged", () => {
    render(<SummaryContentV2 {...base} twoColumns />);
    const nav = screen.getByRole("navigation", { name: "Ir a una sección" });
    expect(Array.from(nav.querySelectorAll("button")).map((b) => b.textContent)).toEqual([
      "Flujo",
      "Topes",
      "Metas",
      "Tarjetas",
    ]);
    for (const el of anchors()) expect(el).not.toBeNull();
  });
});

describe("SummaryContentV2 without twoColumns (today's single column)", () => {
  it("has no column headings and no grid", () => {
    const { container } = render(<SummaryContentV2 {...base} />);
    expect(screen.queryByText("Tu mes hasta hoy")).toBeNull();
    expect(screen.queryByText("Tu plan del mes")).toBeNull();
    expect(container.querySelector(".xl\\:grid-cols-2")).toBeNull();
    expect(container.querySelector(".xl\\:grid")).toBeNull();
  });

  it("keeps the order: hero, chips, flujo, excedente, topes, metas, tarjetas, más detalles", () => {
    render(<SummaryContentV2 {...base} />);
    const hero = screen.getByRole("region", { name: "Cifra principal del resumen" });
    const chips = screen.getByRole("navigation", { name: "Ir a una sección" });
    const [flujo, topes, metas, tarjetas] = anchors();
    const surplus = screen.getByText("Excedente acumulado");
    const more = screen.getByRole("button", { name: "Más detalles" });
    const chain = [hero, chips, flujo, surplus, topes, metas, tarjetas, more];
    for (let i = 0; i < chain.length - 1; i += 1) {
      expect(before(chain[i], chain[i + 1])).toBe(true);
    }
  });

  it("flujo/excedente and the plan blocks are direct children of the one-column container", () => {
    const { container } = render(<SummaryContentV2 {...base} />);
    const root = container.firstElementChild as HTMLElement;
    const [flujo, topes] = anchors();
    expect(flujo.parentElement).toBe(root);
    expect(topes.parentElement).toBe(root);
  });
});

describe("SummaryContentV2 twoColumns: only with something in BOTH columns", () => {
  const noRight: Props = { ...base, budget: null, goals: [], cards: null };

  it("an empty right column (past month, no topes/goals/cards) falls back to one column", () => {
    const { container } = render(
      <SummaryContentV2 {...noRight} period="mes_pasado" twoColumns />,
    );
    expect(container.querySelector(".xl\\:grid-cols-2")).toBeNull();
    expect(screen.queryByText("Cómo te fue")).toBeNull();
    expect(screen.queryByText("Tu plan")).toBeNull();
    // Same DOM as without twoColumns: the cash flow is a direct child of the root.
    const flujo = document.getElementById("resumen-flujo") as HTMLElement;
    expect(flujo.parentElement).toBe(container.firstElementChild);
  });

  it("'todo' with nothing on the right also stays in one column", () => {
    const { container } = render(<SummaryContentV2 {...noRight} period="todo" twoColumns />);
    expect(container.querySelector(".xl\\:grid-cols-2")).toBeNull();
    expect(screen.queryByText("Tu dinero")).toBeNull();
  });

  it("an empty LEFT column (todo without cash flow) falls back too", () => {
    const { container } = render(
      <SummaryContentV2
        {...base}
        period="todo"
        twoColumns
        summary={{ ...summary, total_income: "0", cash_expenses: "0", total_expenses: "0", by_category: [{ category: "x", amount: "1", percentage: 100 }] }}
        profile={{ ...profile, monthly_income: null }}
      />,
    );
    expect(container.querySelector(".xl\\:grid-cols-2")).toBeNull();
  });
});

describe("SummaryContentV2 column titles by period", () => {
  it.each([
    ["este_mes", "Tu mes hasta hoy", "Tu plan del mes"],
    ["mes_pasado", "Cómo te fue", "Tu plan"],
    ["2026-09", "Cómo te fue", "Tu plan"],
    ["todo", "Tu dinero", "Tu plan"],
  ])("%s -> %s / %s", (period, left, right) => {
    render(<SummaryContentV2 {...base} period={period} twoColumns />);
    expect(screen.getByRole("heading", { level: 3, name: left })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: right })).toBeInTheDocument();
  });
});

describe("SummaryContentV2 columns are labelled sections", () => {
  it("each column is a <section> named by its heading", () => {
    render(<SummaryContentV2 {...base} twoColumns />);
    const left = screen.getByRole("region", { name: "Tu mes hasta hoy" });
    const right = screen.getByRole("region", { name: "Tu plan del mes" });
    expect(left.tagName).toBe("SECTION");
    expect(right.tagName).toBe("SECTION");
    expect(left.contains(document.getElementById("resumen-flujo"))).toBe(true);
    expect(right.contains(document.getElementById("resumen-topes"))).toBe(true);
  });
});
