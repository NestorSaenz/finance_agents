import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { CurrencyProvider } from "@/context/CurrencyContext";
import type { BudgetStatusItem, BudgetStatusList } from "@/lib/types";

import { BudgetProgress } from "./BudgetProgress";

function item(id: string, percentage: number, over: Partial<BudgetStatusItem> = {}): BudgetStatusItem {
  return {
    budget: { id, name: `Tope ${id}`, category: null, amount: "1000" },
    spent: String(percentage * 10),
    remaining: "0",
    percentage,
    alert_triggered: false,
    period_start: "2026-11-01",
    period_end: "2026-11-30",
    ...over,
  };
}
// Custom category names so labels are unique and readable.
const make = (n: number, overCount: number): BudgetStatusList => ({
  statuses: Array.from({ length: n }, (_, i) =>
    item(`b${String(i).padStart(2, "0")}`, i < overCount ? 150 - i : 20 + i, {
      budget: { id: `b${i}`, name: `Tope ${String(i).padStart(2, "0")}`, category: `cat${i}`, amount: "1000" },
    }),
  ),
  total_budgeted: "0",
  total_spent: "0",
});

function renderBudgets(props: Partial<React.ComponentProps<typeof BudgetProgress>> = {}) {
  return render(
    <CurrencyProvider currency="COP">
      <BudgetProgress data={make(16, 6)} transactions={[]} {...props} />
    </CurrencyProvider>,
  );
}

// Each row shows its category label ("Cat0", "Cat1"...): count rows by those labels.
const rowLabels = () => screen.queryAllByText(/^Cat\d+$/).map((el) => el.textContent);

describe("BudgetProgress with limit", () => {
  it("lists only the 4 that need attention (the over ones first) and a toggle with the total", () => {
    renderBudgets({ limit: 4 });
    expect(rowLabels()).toHaveLength(4);
    const toggle = screen.getByRole("button", { name: /^Ver los 16 topes/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle.className).toContain("min-h-11");
    expect(toggle.getAttribute("aria-controls")).toBeTruthy();
  });

  it("the toggle unfolds the rest and folds back, with the keyboard too", async () => {
    renderBudgets({ limit: 4 });
    const toggle = screen.getByRole("button", { name: /^Ver los 16 topes/ });
    toggle.focus();
    await userEvent.keyboard("{Enter}");
    expect(rowLabels()).toHaveLength(16);
    const fold = screen.getByRole("button", { name: "Ver solo los que necesitan atención" });
    expect(fold).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById(fold.getAttribute("aria-controls") ?? "")).not.toBeNull();
    await userEvent.keyboard(" ");
    expect(rowLabels()).toHaveLength(4);
    expect(screen.getByRole("button", { name: /^Ver los 16 topes/ })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("with 4 or fewer topes there is no toggle", () => {
    renderBudgets({ data: make(3, 1), limit: 4 });
    expect(screen.queryByRole("button", { name: /Ver los/ })).toBeNull();
    expect(rowLabels()).toHaveLength(3);
  });

  it("hideIncomeSummary hides the 'Tus topes suman' lines", () => {
    const { unmount } = renderBudgets({ monthlyIncome: 14350000, limit: 4 });
    expect(screen.getByText(/Tus topes suman/)).toBeInTheDocument();
    unmount();
    renderBudgets({ monthlyIncome: 14350000, limit: 4, hideIncomeSummary: true });
    expect(screen.queryByText(/Tus topes suman/)).toBeNull();
  });

  it("without a limit every tope is listed, in the original order, and there is no toggle", () => {
    renderBudgets();
    expect(rowLabels()).toHaveLength(16);
    expect(rowLabels()[0]).toBe("Cat0");
    expect(screen.queryByRole("button", { name: /Ver los|necesitan atención/ })).toBeNull();
  });

  it("the collapsed button says how many OVER-limit topes it hides", () => {
    // 16 topes, 9 over: 4 are shown, so 5 over are left out.
    renderBudgets({ data: make(16, 9), limit: 4 });
    expect(screen.getByRole("button", { name: "Ver los 16 topes (5 pasados más)" })).toBeInTheDocument();
  });

  it("uses the singular for one hidden over-limit tope, and says nothing when none is hidden", () => {
    const { unmount } = renderBudgets({ data: make(16, 5), limit: 4 });
    expect(screen.getByRole("button", { name: "Ver los 16 topes (1 pasado más)" })).toBeInTheDocument();
    unmount();
    renderBudgets({ data: make(16, 2), limit: 4 });
    expect(screen.getByRole("button", { name: "Ver los 16 topes" })).toBeInTheDocument();
  });
});
