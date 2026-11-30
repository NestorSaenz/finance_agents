import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { budgetIncomeShare } from "@/lib/budgets";
import { committedOfMonth, type Committed } from "@/lib/committed";
import { formatMoney } from "@/lib/format";
import type { BudgetStatusItem } from "@/lib/types";

import { CommittedCard } from "./CommittedCard";

const money = (v: number) => formatMoney(v).replace(/\s/g, " ");
const norm = (t: string | null | undefined) => (t ?? "").replace(/\s/g, " ");

function topes(amount: string, general?: string): ReturnType<typeof budgetIncomeShare> {
  const item = (id: string, a: string, category: string | null): BudgetStatusItem => ({
    budget: { id, name: id, category, amount: a },
    spent: "0",
    remaining: a,
    percentage: 0,
    alert_triggered: false,
    period_start: "2026-11-01",
    period_end: "2026-11-30",
  });
  return budgetIncomeShare(
    [item("c", amount, "mercado"), ...(general ? [item("g", general, null)] : [])],
    14350000,
  );
}

function committed(over: { topes?: string; metas?: number; income?: number; general?: string } = {}): Committed {
  const c = committedOfMonth(
    topes(over.topes ?? "12700353", over.general),
    over.metas ?? 1200000,
    over.income ?? 14350000,
  );
  expect(c).not.toBeNull();
  return c as Committed;
}

describe("CommittedCard", () => {
  it("Astrid: the stacked bar names the three amounts and the legend repeats them in text", () => {
    render(<CommittedCard data={committed()} />);
    const bar = screen.getByRole("img");
    const label = norm(bar.getAttribute("aria-label"));
    expect(label).toContain(`topes ${money(12700353)}`);
    expect(label).toContain(`ahorro planificado ${money(1200000)}`);
    expect(label).toContain(`sin asignar ${money(14350000 - 13900353)}`);
    expect(screen.getByText("Comprometido del mes")).toBeInTheDocument();
    expect(norm(screen.getByText(/de tu ingreso/, { selector: "span.text-sm" }).parentElement?.textContent)).toContain(
      money(13900353),
    );
    expect(screen.getByText(/96,9%/)).toBeInTheDocument();
    // Reconciles with "Tus topes suman" (same number, same %).
    const topesLine = screen.getByText(/Tus topes suman/).textContent;
    expect(norm(topesLine)).toContain(money(12700353));
    expect(topesLine).toContain("88,5%");
    expect(norm(screen.getByText(/Ahorro planificado del mes/).textContent)).toContain("8,4%");
    expect(screen.getByText(/Sin asignar/)).toBeInTheDocument();
  });

  it("always carries the note that it is a proposal, not spending", () => {
    render(<CommittedCard data={committed()} />);
    expect(
      screen.getByText(
        "Es lo que te propusiste, no lo que gastaste. El ahorro planificado no cuenta como gasto.",
      ),
    ).toBeInTheDocument();
  });

  it("over the income: full bar, no free part, and 'Te pasas por' in red; savings never red", () => {
    const data = committed({ topes: "14000000", metas: 1500000 }); // 15.500.000 of 14.350.000
    const { container } = render(<CommittedCard data={data} />);
    expect(screen.queryByText(/Sin asignar/)).toBeNull();
    expect(norm(screen.getByRole("img").getAttribute("aria-label"))).not.toContain("sin asignar");
    const warning = screen.getByText(/Te pasas por/);
    expect(norm(warning.textContent)).toContain(money(1150000));
    expect(warning.textContent).toContain("(8%)");
    expect(warning.className).toContain("text-negative");
    // The planned saving is never red.
    const metasLine = screen.getByText(/Ahorro planificado del mes/);
    expect(metasLine.className).not.toContain("negative");
    expect(container.querySelectorAll(".bg-negative, .bg-red-500, .bg-red-600")).toHaveLength(0);
    // The segments fill the whole bar.
    const widths = Array.from(screen.getByRole("img").children).map((el) =>
      parseFloat((el as HTMLElement).style.width),
    );
    expect(widths.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 5);
  });

  it("only plan: no topes segment or line", () => {
    const data = committedOfMonth(topes("0"), 500000, 14350000);
    expect(data).not.toBeNull();
    render(<CommittedCard data={data as Committed} />);
    expect(screen.queryByText(/Tus topes suman/)).toBeNull();
    expect(norm(screen.getByRole("img").getAttribute("aria-label"))).not.toContain("topes");
    expect(screen.getByText(/Ahorro planificado del mes/)).toBeInTheDocument();
  });

  it("only topes: no plan segment or line", () => {
    render(<CommittedCard data={committed({ metas: 0 })} />);
    expect(screen.queryByText(/Ahorro planificado del mes/)).toBeNull();
    expect(norm(screen.getByRole("img").getAttribute("aria-label"))).not.toContain("ahorro");
  });

  it("lists the overall tope apart from the total", () => {
    render(<CommittedCard data={committed({ general: "9000000" })} />);
    const line = screen.getByText(/Tope general/);
    expect(norm(line.textContent)).toContain(money(9000000));
    expect(line.textContent).toContain("(aparte del total)");
  });

  it("the title is a heading below the section's h3", () => {
    render(<CommittedCard data={committed()} />);
    expect(screen.getByRole("heading", { level: 4, name: "Comprometido del mes" })).toBeInTheDocument();
  });

  it("topes and plan segments are visibly distinct (not just contiguous shades) and the legend squares match", () => {
    const { container } = render(<CommittedCard data={committed()} />);
    const bar = screen.getByRole("img");
    expect(bar.className).toContain("gap-0.5");
    const [topesSeg, metasSeg, freeSeg] = Array.from(bar.children) as HTMLElement[];
    expect(topesSeg.className).toContain("bg-brand-700");
    expect(metasSeg.className).toContain("bg-emerald-500");
    expect(freeSeg.className).toContain("bg-slate-200");
    const squares = Array.from(container.querySelectorAll("span.rounded-sm")).map((el) => el.className);
    expect(squares[0]).toContain("bg-brand-700");
    expect(squares[1]).toContain("bg-emerald-500");
    expect(squares[2]).toContain("bg-slate-200");
    expect(container.innerHTML).not.toMatch(/red-|negative.*(Ahorro)/);
  });

  it("a rounding-level excess never reads '0%' next to a full bar", () => {
    // Total 100,04% of the income: over by an amount that rounds to 0,0%.
    const c = committedOfMonth(topes("14000000"), 355740, 14350000);
    expect(c?.exceso).toBeGreaterThan(0);
    expect(c?.totalPct).toBe(100);
    expect(c).not.toBeNull();
    render(<CommittedCard data={c as Committed} />);
    const warning = screen.getByText(/Te pasas por/);
    expect(warning.textContent).toContain("(menos de 0,1%)");
    expect(warning.textContent).not.toMatch(/\(0\s?%\)/);
  });

  it("a rounding-level free part says 'menos de 0,1%' instead of 0%", () => {
    const c = committedOfMonth(topes("14000000"), 349000, 14350000); // 1.000 of 14.350.000 left
    expect(c?.libre).toBe(1000);
    expect(c).not.toBeNull();
    render(<CommittedCard data={c as Committed} />);
    expect(screen.getByText(/Sin asignar/).textContent).toContain("menos de 0,1%");
  });
});
