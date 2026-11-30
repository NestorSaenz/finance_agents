import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DashboardPanel } from "./DashboardPanel";

const mocks = vi.hoisted(() => ({
  summary: vi.fn(),
  transactions: vi.fn(),
  budget: vi.fn(),
  profile: vi.fn(),
  goals: vi.fn(),
  cards: vi.fn(),
  payments: vi.fn(),
  contributions: vi.fn(),
  excedente: vi.fn(),
  recurring: vi.fn(),
  plan: vi.fn(),
  monthly: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  api: {
    spendingSummary: (...a: unknown[]) => mocks.summary(...a),
    transactions: (...a: unknown[]) => mocks.transactions(...a),
    budgetStatus: (...a: unknown[]) => mocks.budget(...a),
    profile: (...a: unknown[]) => mocks.profile(...a),
    goals: (...a: unknown[]) => mocks.goals(...a),
    cardsStatus: (...a: unknown[]) => mocks.cards(...a),
    cardPayments: (...a: unknown[]) => mocks.payments(...a),
    goalContributions: (...a: unknown[]) => mocks.contributions(...a),
    excedente: (...a: unknown[]) => mocks.excedente(...a),
    recurring: (...a: unknown[]) => mocks.recurring(...a),
    goalPlanStatus: (...a: unknown[]) => mocks.plan(...a),
    goalMonthly: (...a: unknown[]) => mocks.monthly(...a),
  },
  ApiError: class ApiError extends Error {},
}));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ token: "tok" }) }));

beforeEach(() => {
  window.localStorage.clear();
  mocks.summary.mockReset().mockResolvedValue({
    period: "este_mes",
    total_income: "100000",
    total_expenses: "40000",
    balance: "60000",
    by_category: [{ category: "restaurantes", amount: "40000", percentage: 100 }],
    credit_expenses: "25000",
    cash_expenses: "15000",
  });
  mocks.transactions.mockReset().mockResolvedValue({ transactions: [], total: 0, page: 1, page_size: 0 });
  mocks.budget.mockReset().mockResolvedValue({ statuses: [], total_budgeted: "0", total_spent: "0" });
  mocks.profile.mockReset().mockResolvedValue({
    display_name: "N",
    monthly_income: "10000000",
    savings_goal_percentage: "20",
    onboarding_completed: true,
  });
  mocks.goals.mockReset().mockResolvedValue({ goals: [], total: 0, total_contributed: "0" });
  mocks.cards.mockReset().mockResolvedValue({ cards: [], total_limit: "0", total_balance: "0", total_available: "0" });
  mocks.payments.mockReset().mockResolvedValue({ payments: [], total: "0" });
  mocks.contributions.mockReset().mockResolvedValue({ contributions: [], total: "0" });
  mocks.excedente.mockReset().mockResolvedValue({ accumulated_surplus: "500" });
  mocks.recurring.mockReset().mockResolvedValue({ recurring: [], total: 0 });
  mocks.plan.mockReset().mockResolvedValue({
    statuses: [],
    total_planned: {},
    total_effective_planned: {},
    total_saved: {},
    total_withdrawn: {},
  });
  mocks.monthly.mockReset().mockResolvedValue({ lines: [] });
});
afterEach(() => window.history.replaceState(null, "", "/"));

function aside(): HTMLElement {
  return screen.getByRole("complementary", { name: "Resumen financiero" });
}

describe("DashboardPanel expand button (redesign, xl+)", () => {
  it("does not exist with the redesign off", async () => {
    render(<DashboardPanel open onClose={() => {}} />);
    await screen.findByText("Flujo de caja");
    expect(screen.queryByRole("button", { name: /Ampliar resumen/ })).toBeNull();
    expect(aside().className).not.toContain("xl:w-[44rem]");
  });

  it("with ?nuevo=1 it is a 44px, xl-only toggle that widens only the aside", async () => {
    window.history.replaceState(null, "", "/?nuevo=1");
    render(<DashboardPanel open onClose={() => {}} />);
    const button = await screen.findByRole("button", { name: "Ampliar resumen" });
    expect(button).toHaveAttribute("aria-pressed", "false");
    expect(button.className).toContain("hidden");
    expect(button.className).toContain("xl:inline-flex");
    expect(button.className).toContain("h-11 w-11");
    expect(aside().className).not.toContain("xl:w-[44rem]");
    // It sits before "Actualizar".
    const refresh = screen.getByRole("button", { name: "Actualizar resumen" });
    expect(button.compareDocumentPosition(refresh) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await userEvent.click(button);
    // The accessible name is FIXED; aria-pressed carries the state, the title the hint.
    const reduce = screen.getByRole("button", { name: "Ampliar resumen" });
    expect(reduce).toBe(button);
    expect(reduce).toHaveAttribute("aria-pressed", "true");
    expect(reduce).toHaveAttribute("title", "Reducir resumen");
    expect(aside().className).toContain("xl:w-[44rem]");
    expect(aside().className).toContain("2xl:w-[56rem]");
    expect(aside().className).toContain("xl:max-w-none");
    // Below xl nothing changes: the lg width is still there.
    expect(aside().className).toContain("lg:w-[28rem]");

    await userEvent.click(reduce);
    expect(reduce).toHaveAttribute("aria-pressed", "false");
    expect(reduce).toHaveAttribute("title", "Ampliar resumen");
    expect(aside().className).not.toContain("xl:w-[44rem]");
  });

  it("there is no button in Movimientos, and the width goes back to normal", async () => {
    window.history.replaceState(null, "", "/?nuevo=1");
    render(<DashboardPanel open onClose={() => {}} />);
    await userEvent.click(await screen.findByRole("button", { name: "Ampliar resumen" }));
    expect(aside().className).toContain("xl:w-[44rem]");

    await userEvent.click(screen.getByRole("button", { name: "Movimientos" }));
    expect(screen.queryByRole("button", { name: /Ampliar resumen/ })).toBeNull();
    expect(aside().className).not.toContain("xl:w-[44rem]");

    await userEvent.click(screen.getByRole("button", { name: "Resumen" }));
    expect(screen.getByRole("button", { name: "Ampliar resumen" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(aside().className).toContain("xl:w-[44rem]");
  });

  it("remembers the choice for the next visit", async () => {
    window.history.replaceState(null, "", "/?nuevo=1");
    const first = render(<DashboardPanel open onClose={() => {}} />);
    await userEvent.click(await screen.findByRole("button", { name: "Ampliar resumen" }));
    first.unmount();
    render(<DashboardPanel open onClose={() => {}} />);
    expect(await screen.findByRole("button", { name: "Ampliar resumen" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(aside().className).toContain("xl:w-[44rem]");
  });

  it("when widened, the summary renders its two columns", async () => {
    window.history.replaceState(null, "", "/?nuevo=1");
    render(<DashboardPanel open onClose={() => {}} />);
    expect(screen.queryByText("Tu mes hasta hoy")).toBeNull();
    await screen.findByRole("button", { name: "Ampliar resumen" });
    await userEvent.click(screen.getByRole("button", { name: "Ampliar resumen" }));
    expect(screen.getByText("Tu mes hasta hoy")).toBeInTheDocument();
    expect(screen.getByText("Tu plan del mes")).toBeInTheDocument();
  });
});
