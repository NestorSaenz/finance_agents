import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SectionJumps } from "./SectionJumps";

function rect(top: number): DOMRect {
  return { top, bottom: top + 10, left: 0, right: 0, width: 0, height: 10, x: 0, y: top, toJSON: () => ({}) };
}

/** A panel (overflow-hidden aside) with a scrolling body that holds the sections. */
function Host() {
  return (
    <aside style={{ overflow: "hidden" }}>
      <header>
        <h2>Resumen</h2>
      </header>
      <div data-testid="scroller" style={{ overflowY: "auto" }}>
        <SectionJumps sections={[{ id: "s-topes", label: "Topes" }]} />
        <div id="s-topes">
          <h3>Cómo voy en cada categoría</h3>
        </div>
      </div>
    </aside>
  );
}

/** jsdom has no layout: say the element has more content than its box. */
function makeScrollable(el: HTMLElement, scrollHeight = 1000, clientHeight = 400) {
  Object.defineProperty(el, "scrollHeight", { configurable: true, value: scrollHeight });
  Object.defineProperty(el, "clientHeight", { configurable: true, value: clientHeight });
}

afterEach(() => {
  vi.restoreAllMocks();
  // @ts-expect-error cleanup of the stubbed prototype method
  delete Element.prototype.scrollIntoView;
});

describe("jumpToSection scrolls only the panel's scroll container", () => {
  it("calls container.scrollTo with the computed top and never scrollIntoView", async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    render(<Host />);
    const scroller = screen.getByTestId("scroller");
    const scrollTo = vi.fn();
    scroller.scrollTo = scrollTo as unknown as typeof scroller.scrollTo;
    makeScrollable(scroller);
    scroller.scrollTop = 120;
    vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue(rect(100));
    const target = document.getElementById("s-topes") as HTMLElement;
    vi.spyOn(target, "getBoundingClientRect").mockReturnValue(rect(500));

    await userEvent.click(screen.getByRole("button", { name: "Topes" }));

    // 500 (target) - 100 (container) + 120 (already scrolled) - 8 (gap) = 512
    expect(scrollTo).toHaveBeenCalledWith({ top: 512, behavior: "smooth" });
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("uses behavior 'auto' with prefers-reduced-motion", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) =>
        ({ matches: query.includes("reduce"), media: query }) as unknown as MediaQueryList,
    );
    render(<Host />);
    const scroller = screen.getByTestId("scroller");
    const scrollTo = vi.fn();
    scroller.scrollTo = scrollTo as unknown as typeof scroller.scrollTo;
    makeScrollable(scroller);
    vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue(rect(0));
    vi.spyOn(document.getElementById("s-topes") as HTMLElement, "getBoundingClientRect").mockReturnValue(rect(50));

    await userEvent.click(screen.getByRole("button", { name: "Topes" }));

    expect(scrollTo).toHaveBeenCalledWith({ top: 42, behavior: "auto" });
  });

  it("still moves focus to the heading without scrolling the page", async () => {
    render(<Host />);
    const scroller = screen.getByTestId("scroller");
    scroller.scrollTo = vi.fn() as unknown as typeof scroller.scrollTo;
    await userEvent.click(screen.getByRole("button", { name: "Topes" }));
    const heading = screen.getByRole("heading", { name: "Cómo voy en cada categoría" });
    expect(heading).toHaveFocus();
    expect(heading).toHaveAttribute("tabindex", "-1");
  });

  it("does not touch the panel: the aside and the header are never scrolled", async () => {
    render(<Host />);
    const aside = document.querySelector("aside") as HTMLElement;
    const asideScrollTo = vi.fn();
    aside.scrollTo = asideScrollTo as unknown as typeof aside.scrollTo;
    const scroller = screen.getByTestId("scroller");
    scroller.scrollTo = vi.fn() as unknown as typeof scroller.scrollTo;
    await userEvent.click(screen.getByRole("button", { name: "Topes" }));
    expect(asideScrollTo).not.toHaveBeenCalled();
    expect(aside.scrollTop).toBe(0);
  });

  it("falls back to scrollIntoView when no ancestor scrolls", async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    render(
      <div>
        <SectionJumps sections={[{ id: "s-plain", label: "Plano" }]} />
        <div id="s-plain">
          <h3>Sección</h3>
        </div>
      </div>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Plano" }));
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "start", behavior: "smooth" });
  });

  it("skips an ancestor with overflow-y auto that has nothing to scroll (e.g. a chip strip)", async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    render(
      <div data-testid="strip" style={{ overflowY: "auto" }}>
        <SectionJumps sections={[{ id: "s-x", label: "X" }]} />
        <div id="s-x">
          <h3>Sección X</h3>
        </div>
      </div>,
    );
    const strip = screen.getByTestId("strip");
    const scrollTo = vi.fn();
    strip.scrollTo = scrollTo as unknown as typeof strip.scrollTo;
    makeScrollable(strip, 400, 400); // no overflow: not a real scroller
    await userEvent.click(screen.getByRole("button", { name: "X" }));
    expect(scrollTo).not.toHaveBeenCalled();
    expect(scrollIntoView).toHaveBeenCalled();
  });

  it("picks the real scroller even when a nearer ancestor does not overflow", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    render(
      <div data-testid="outer" style={{ overflowY: "auto" }}>
        <div data-testid="inner" style={{ overflowY: "auto" }}>
          <SectionJumps sections={[{ id: "s-y", label: "Y" }]} />
          <div id="s-y">
            <h3>Sección Y</h3>
          </div>
        </div>
      </div>,
    );
    const outer = screen.getByTestId("outer");
    const inner = screen.getByTestId("inner");
    const outerScroll = vi.fn();
    outer.scrollTo = outerScroll as unknown as typeof outer.scrollTo;
    inner.scrollTo = vi.fn() as unknown as typeof inner.scrollTo;
    makeScrollable(outer);
    makeScrollable(inner, 300, 300);
    await userEvent.click(screen.getByRole("button", { name: "Y" }));
    expect(outerScroll).toHaveBeenCalled();
    expect(inner.scrollTo).not.toHaveBeenCalled();
  });
});
