"use client";

export interface JumpSection {
  /** id of the wrapper element of the section (inside the scrolling panel). */
  id: string;
  /** Short text on the chip. */
  label: string;
  /** Full name for screen readers (defaults to `label`). */
  fullLabel?: string;
}

/** The nearest ancestor that really scrolls vertically: overflow-y auto | scroll AND
 *  content taller than the box (an overflow-x-auto strip, for example, is skipped). */
function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let node = el.parentElement; node; node = node.parentElement) {
    const overflowY = window.getComputedStyle(node).overflowY;
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) {
      return node;
    }
  }
  return null;
}

/** Gap kept above the section when it lands at the top of the scroll area; it matches
 *  the `scroll-mt-2` (0.5rem) of the section wrappers used by the scrollIntoView fallback. */
const SCROLL_OFFSET_PX = 8;

/** Move to a section INSIDE the panel's scroll container and put focus on its
 *  heading (or the section itself). Only that container scrolls: scrollIntoView
 *  would also shift the panel (overflow-hidden) and push its header and the view /
 *  period selectors out of sight. Motion is skipped with prefers-reduced-motion. */
export function jumpToSection(id: string): void {
  const target = document.getElementById(id);
  if (!target) return;
  const reduced =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const behavior = reduced ? "auto" : "smooth";
  const container = scrollParent(target);
  if (container) {
    const top =
      target.getBoundingClientRect().top -
      container.getBoundingClientRect().top +
      container.scrollTop -
      SCROLL_OFFSET_PX;
    container.scrollTo?.({ top, behavior });
  } else {
    // No scrolling ancestor found: keep the plain behavior.
    target.scrollIntoView?.({ block: "start", behavior });
  }
  const heading = target.querySelector<HTMLElement>("h2, h3") ?? target;
  if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
  heading.classList.add("focus:outline-none");
  heading.focus({ preventScroll: true });
}

/** Chips that jump to the sections that exist (one chip per shown section). */
export function SectionJumps({ sections }: { sections: JumpSection[] }) {
  if (sections.length === 0) return null;
  return (
    <nav aria-label="Ir a una sección" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {sections.map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => jumpToSection(s.id)}
          aria-label={s.fullLabel ?? s.label}
          className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-line bg-surface px-3 text-sm font-medium text-ink transition-colors hover:border-brand-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
        >
          {s.label}
        </button>
      ))}
    </nav>
  );
}
