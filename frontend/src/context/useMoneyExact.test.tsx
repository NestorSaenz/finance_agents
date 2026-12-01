import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";

import { CurrencyProvider, useMoney } from "@/context/CurrencyContext";

const wrap = (currency: string) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <CurrencyProvider currency={currency}>{children}</CurrencyProvider>;
  };

describe("useMoney({ exact })", () => {
  it("the default formatter keeps hiding cents in COP", () => {
    const { result } = renderHook(() => useMoney(), { wrapper: wrap("COP") });
    expect(result.current(26.52)).not.toMatch(/,52/);
  });

  it("exact shows the cents of a movement", () => {
    const { result } = renderHook(() => useMoney({ exact: true }), { wrapper: wrap("COP") });
    expect(result.current("26.52")).toMatch(/26,52/);
    expect(result.current(1500000)).not.toMatch(/,00/);
  });

  it("exact: false is the same as no options", () => {
    const { result: plain } = renderHook(() => useMoney(), { wrapper: wrap("COP") });
    const { result: off } = renderHook(() => useMoney({ exact: false }), { wrapper: wrap("COP") });
    expect(off.current(26.52)).toBe(plain.current(26.52));
  });

  it("re-creates the formatter when `exact` changes (it is a dependency)", () => {
    const { result, rerender } = renderHook(({ exact }) => useMoney({ exact }), {
      wrapper: wrap("COP"),
      initialProps: { exact: false },
    });
    const before = result.current;
    expect(before(26.52)).not.toMatch(/,52/);
    rerender({ exact: true });
    expect(result.current).not.toBe(before);
    expect(result.current(26.52)).toMatch(/26,52/);
  });

  it("keeps the same function between renders when nothing changes", () => {
    const { result, rerender } = renderHook(() => useMoney({ exact: true }), { wrapper: wrap("COP") });
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });
});
