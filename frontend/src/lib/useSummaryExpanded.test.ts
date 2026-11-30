import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { readExpanded, useSummaryExpanded } from "@/lib/useSummaryExpanded";

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("useSummaryExpanded", () => {
  it("is off by default", () => {
    const { result } = renderHook(() => useSummaryExpanded());
    expect(result.current[0]).toBe(false);
  });

  it("toggles and persists the choice", () => {
    const { result } = renderHook(() => useSummaryExpanded());
    act(() => result.current[1]());
    expect(result.current[0]).toBe(true);
    expect(window.localStorage.getItem("safi:resumen-ampliado")).toBe("1");
    act(() => result.current[1]());
    expect(result.current[0]).toBe(false);
    expect(window.localStorage.getItem("safi:resumen-ampliado")).toBe("0");
  });

  it("restores the stored choice after mount", () => {
    window.localStorage.setItem("safi:resumen-ampliado", "1");
    const { result } = renderHook(() => useSummaryExpanded());
    expect(result.current[0]).toBe(true);
  });

  it("a blocked storage never breaks: reading gives false and toggling still works in memory", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const { result } = renderHook(() => useSummaryExpanded());
    expect(result.current[0]).toBe(false);
    act(() => result.current[1]());
    expect(result.current[0]).toBe(true);
  });

  it("readExpanded handles a missing store and odd values", () => {
    expect(readExpanded(null)).toBe(false);
    expect(readExpanded({ getItem: () => "yes" })).toBe(false);
    expect(readExpanded({ getItem: () => "1" })).toBe(true);
    expect(
      readExpanded({
        getItem: () => {
          throw new Error("x");
        },
      }),
    ).toBe(false);
  });
});
