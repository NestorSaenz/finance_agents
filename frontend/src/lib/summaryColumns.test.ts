import { describe, expect, it } from "vitest";

import { summaryColumnTitles } from "@/lib/summary";

describe("summaryColumnTitles", () => {
  it("names the columns by period", () => {
    expect(summaryColumnTitles("este_mes")).toEqual({ left: "Tu mes hasta hoy", right: "Tu plan del mes" });
    expect(summaryColumnTitles("mes_pasado")).toEqual({ left: "Cómo te fue", right: "Tu plan" });
    expect(summaryColumnTitles("2026-06")).toEqual({ left: "Cómo te fue", right: "Tu plan" });
    expect(summaryColumnTitles("todo")).toEqual({ left: "Tu dinero", right: "Tu plan" });
  });
});
