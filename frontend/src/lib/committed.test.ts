import { describe, expect, it } from "vitest";

import {
  budgetIncomeShare,
  ATTENTION_LIMIT,
  budgetsNeedingAttention,
  planIncomeShare,
  sortByAttention,
} from "@/lib/budgets";
import { committedOfMonth } from "@/lib/committed";
import type { BudgetStatusItem } from "@/lib/types";

function status(
  id: string,
  amount: string,
  over: Partial<BudgetStatusItem> = {},
  category: string | null = "otros",
): BudgetStatusItem {
  return {
    budget: { id, name: `Tope ${id}`, category, amount },
    spent: "0",
    remaining: amount,
    percentage: 0,
    alert_triggered: false,
    period_start: "2026-11-01",
    period_end: "2026-11-30",
    ...over,
  };
}

const share = (amounts: string[], income: number, general?: string) =>
  budgetIncomeShare(
    [
      ...amounts.map((a, i) => status(`c${i}`, a)),
      ...(general ? [status("g", general, {}, null)] : []),
    ],
    income,
  );

describe("committedOfMonth", () => {
  it("Astrid: topes 12.700.353 + plan 1.200.000 of 14.350.000", () => {
    const c = committedOfMonth(share(["12700353"], 14350000), 1200000, 14350000);
    expect(c?.topes).toBe(12700353);
    expect(c?.metas).toBe(1200000);
    expect(c?.total).toBe(13900353);
    expect(c?.totalPct).toBe(96.9);
    expect(c?.topesPct).toBe(88.5);
    expect(c?.metasPct).toBe(8.4);
    expect(c?.libre).toBe(14350000 - 13900353);
    expect(c?.exceso).toBe(0);
  });

  it("over the income: no free part and the excess", () => {
    const c = committedOfMonth(share(["900"], 1000), 300, 1000);
    expect(c?.totalPct).toBe(120);
    expect(c?.libre).toBe(0);
    expect(c?.exceso).toBe(200);
  });

  it("exactly the income leaves neither free nor excess", () => {
    const c = committedOfMonth(share(["700"], 1000), 300, 1000);
    expect(c?.libre).toBe(0);
    expect(c?.exceso).toBe(0);
  });

  it("is null without a usable income", () => {
    for (const income of [null, undefined, 0, -5, Number.NaN]) {
      expect(committedOfMonth(share(["100"], 1000), 50, income)).toBeNull();
    }
    expect(committedOfMonth(null, 50, 1000)?.metas).toBe(50); // no topes share, plan only
  });

  it("is null when there is neither topes nor plan", () => {
    expect(committedOfMonth(share([], 1000), 0, 1000)).toBeNull();
    expect(committedOfMonth(null, 0, 1000)).toBeNull();
  });

  it("only plan: topes are zero", () => {
    const c = committedOfMonth(share([], 1000), 250, 1000);
    expect(c).toMatchObject({ topes: 0, metas: 250, total: 250, totalPct: 25, topesPct: 0 });
  });

  it("only topes: metas are zero", () => {
    const c = committedOfMonth(share(["400"], 1000), 0, 1000);
    expect(c).toMatchObject({ topes: 400, metas: 0, total: 400, metasPct: 0 });
  });

  it("keeps the overall tope apart: it never enters the total", () => {
    const c = committedOfMonth(share(["300"], 1000, "900"), 100, 1000);
    expect(c?.total).toBe(400);
    expect(c?.overall).toEqual({ amount: 900, pct: 90 });
  });

  it("reconciles with the topes share and with planIncomeShare's combined line", () => {
    const topes = share(["12700353"], 14350000);
    const c = committedOfMonth(topes, 1200000, 14350000);
    expect(c?.total).toBe((topes?.categoryTotal ?? 0) + 1200000);
    const plan = planIncomeShare(14350000, 1200000, topes?.categoryTotal ?? 0);
    expect(c?.total).toBe(plan?.combined?.amount);
    expect(c?.totalPct).toBe(plan?.combined?.pct);
  });
});

describe("budgetsNeedingAttention", () => {
  const sixteen = Array.from({ length: 16 }, (_, i) =>
    status(String(i).padStart(2, "0"), "100", {
      percentage: i < 6 ? 120 + i : 10 + i,
    }),
  );

  it("16 topes with 6 over: 4 shown, 12 hidden, overCount 6", () => {
    const a = budgetsNeedingAttention(sixteen, 4);
    expect(a.shown).toHaveLength(4);
    expect(a.hiddenCount).toBe(12);
    expect(a.overCount).toBe(6);
    expect(a.shown.every((s) => s.percentage > 100)).toBe(true);
    // The most over come first.
    expect(a.shown.map((s) => s.percentage)).toEqual([125, 124, 123, 122]);
  });

  it("orders: over, then alert triggered, then % used, then name", () => {
    const list = [
      status("z", "1", { percentage: 50 }),
      status("a", "1", { percentage: 50 }),
      status("w", "1", { percentage: 70 }),
      status("alert", "1", { percentage: 30, alert_triggered: true }),
      status("over", "1", { percentage: 101 }),
    ];
    const names = budgetsNeedingAttention(list, 10).shown.map((s) => s.budget.id);
    expect(names).toEqual(["over", "alert", "w", "a", "z"]);
  });

  it("100% exactly is not over; defaults to 4; does not mutate its input", () => {
    const list = [status("a", "1", { percentage: 100 }), ...sixteen];
    const copy = [...list];
    const a = budgetsNeedingAttention(list);
    expect(a.shown).toHaveLength(4);
    expect(list).toEqual(copy);
    expect(budgetsNeedingAttention([status("x", "1", { percentage: 100 })]).overCount).toBe(0);
  });

  it("fewer than n: nothing hidden", () => {
    const a = budgetsNeedingAttention([status("a", "1")], 4);
    expect(a).toMatchObject({ hiddenCount: 0, overCount: 0 });
    expect(a.shown).toHaveLength(1);
  });
});

describe("sortByAttention / ATTENTION_LIMIT", () => {
  it("sorts a copy: over first, then alerts, then % used, then name", () => {
    const list = [
      status("b", "1", { percentage: 50 }),
      status("a", "1", { percentage: 50 }),
      status("alert", "1", { percentage: 30, alert_triggered: true }),
      status("over", "1", { percentage: 101 }),
    ];
    const before = [...list];
    expect(sortByAttention(list).map((s) => s.budget.id)).toEqual(["over", "alert", "a", "b"]);
    expect(list).toEqual(before);
  });

  it("budgetsNeedingAttention defaults to the shared limit and agrees with the sort", () => {
    expect(ATTENTION_LIMIT).toBe(4);
    const list = Array.from({ length: 7 }, (_, i) => status(`t${i}`, "1", { percentage: i * 10 }));
    const a = budgetsNeedingAttention(list);
    expect(a.shown).toEqual(sortByAttention(list).slice(0, ATTENTION_LIMIT));
    expect(a.hiddenCount).toBe(3);
  });
});
