"use client";

import { useLayoutEffect, useRef, ViewTransition } from "react";
import { useCalm } from "@/components/shell/calm";

/*
 * Next.js scrolls a new page to the top only once the view transition is under way, which would show
 * it part-way down first. So it's done here, as the page goes in. Not for back and forward: those
 * return to where you were.
 */
let wentBack = false;
let leftAPage = false;
if (typeof window !== "undefined") window.addEventListener("popstate", () => (wentBack = true));

/**
 * Wraps the content of a page inside the library. On navigation the browser's View Transitions API
 * slips the old page away and settles the new one in (see "View transitions" in globals.css).
 * It goes in each page.tsx, not the layout: layouts stay mounted, so nothing there enters or leaves.
 * Moves behind the curtain (sign-in and out) carry the "curtain" type and don't animate twice.
 *
 * Next.js keeps recent pages alive but hidden. When one is shown again its entrance animations would
 * all replay, so it is marked `data-restored` for a moment and simply appears where you left it.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const calm = useCalm();
  const hiddenAt = useRef<number | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (leftAPage && !wentBack) window.scrollTo({ top: 0, behavior: "instant" });
    leftAPage = wentBack = false;

    let timer: ReturnType<typeof setTimeout> | undefined;
    // Strict Mode re-runs effects at once in development; only a real hide-and-show counts.
    if (hiddenAt.current !== null && performance.now() - hiddenAt.current > 50) {
      el.dataset.restored = "";
      timer = setTimeout(() => delete el.dataset.restored, 2500);
    }
    return () => {
      clearTimeout(timer);
      leftAPage = true;
      hiddenAt.current = performance.now();
    };
  }, []);

  // The staff side swaps pages at once.
  if (calm) return <div ref={ref}>{children}</div>;

  return (
    <ViewTransition enter={{ curtain: "none", default: "page" }} exit={{ curtain: "none", default: "page" }} default="none">
      <div ref={ref}>{children}</div>
    </ViewTransition>
  );
}
