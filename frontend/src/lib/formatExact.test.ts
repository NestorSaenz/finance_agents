import { describe, expect, it } from "vitest";

import { formatMoney, hasCents } from "@/lib/format";

describe("formatMoney with { exact: true }", () => {
  it("shows the cents of a COP amount that has them (26,52 is not 27)", () => {
    expect(formatMoney(26.52, "COP", { exact: true })).toMatch(/26,52/);
    expect(formatMoney("26.52", "COP", { exact: true })).toMatch(/26,52/);
  });

  it("without exact the cents stay hidden (the default is unchanged)", () => {
    expect(formatMoney(26.52, "COP")).not.toMatch(/,52/);
    expect(formatMoney(26.52, "COP")).toMatch(/27/);
    expect(formatMoney(26.52, "COP", {})).toBe(formatMoney(26.52, "COP"));
  });

  it("a whole amount never gets cents, even with exact", () => {
    expect(formatMoney(27, "COP", { exact: true })).toBe(formatMoney(27, "COP"));
    expect(formatMoney("27.00", "COP", { exact: true })).toBe(formatMoney(27, "COP"));
    expect(formatMoney(1500000, "COP", { exact: true })).not.toMatch(/,00/);
  });

  it("float noise is not a cents part: 0.30000000000000004 reads like 0.3", () => {
    expect(formatMoney(0.30000000000000004, "COP", { exact: true })).toBe(
      formatMoney(0.3, "COP", { exact: true }),
    );
    expect(formatMoney(0.3, "COP", { exact: true })).toMatch(/0,30/);
  });

  it("USD (already 2 decimals) is identical with and without exact", () => {
    for (const value of [26.52, 27, 1234.5, "0.07"]) {
      expect(formatMoney(value, "USD", { exact: true })).toBe(formatMoney(value, "USD"));
    }
  });

  it("negative amounts keep their cents", () => {
    expect(formatMoney(-26.52, "COP", { exact: true })).toMatch(/26,52/);
    expect(formatMoney(-26.52, "COP", { exact: true })).toMatch(/-|−/);
  });

  it("other zero-decimal currencies behave the same way", () => {
    expect(formatMoney(10.5, "CLP", { exact: true })).toMatch(/10,50/);
    expect(formatMoney(10, "CLP", { exact: true })).toBe(formatMoney(10, "CLP"));
  });

  it("an invalid amount is still a dash", () => {
    expect(formatMoney("abc", "COP", { exact: true })).toBe("—");
  });
});

describe("hasCents", () => {
  it("tells real cents from whole amounts and float noise", () => {
    expect(hasCents(26.52)).toBe(true);
    expect(hasCents(-0.01)).toBe(true);
    expect(hasCents(27)).toBe(false);
    expect(hasCents(0)).toBe(false);
    expect(hasCents(0.30000000000000004)).toBe(true); // 0.30 really has cents
    expect(hasCents(1.0000000000000002)).toBe(false);
  });
});
