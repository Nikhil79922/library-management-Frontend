import type Lenis from "lenis";

/** The page's smooth scroller, when there is one (mouse and trackpad; see SmoothScroll). */
let scroller: Lenis | null = null;

export function setScroller(lenis: Lenis | null) {
  scroller = lenis;
}

/** Let go of any scroll still gliding, e.g. because the page under it has changed. */
export function settleScroll() {
  scroller?.scrollTo(window.scrollY, { immediate: true, force: true });
}

/** Bring the top of a list back into view after paging. Does nothing if it's already on screen. */
export function scrollToTopOf(el: HTMLElement | null) {
  if (!el) return;
  const header = document.querySelector("header.sticky")?.clientHeight ?? 0;
  const top = el.getBoundingClientRect().top - header - 24;
  if (top >= 0) return;
  const target = Math.max(0, window.scrollY + top);
  if (scroller) {
    // It notices a new page height a moment late, and would stop short at the end of the old one.
    scroller.resize();
    scroller.scrollTo(target, { duration: 0.9 });
  } else window.scrollTo({ top: target, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
