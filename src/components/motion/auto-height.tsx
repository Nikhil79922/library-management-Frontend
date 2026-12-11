"use client";

import { useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * Eases to its content's new height whenever that changes (a step, a tab, an error message) instead
 * of jumping. The box keeps `height: auto`; only the difference is animated, so nothing can get stuck
 * at a stale size.
 */
export function AutoHeight({ children, className }: { children: React.ReactNode; className?: string }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const box = outer.current;
    const content = inner.current;
    if (!box || !content || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let last: number | null = null;
    let running: Animation | null = null;

    const ro = new ResizeObserver(() => {
      const next = content.offsetHeight;
      const from = running ? box.offsetHeight : last;
      last = next;
      // Hidden, first measured, or too small a change to notice.
      if (!from || !next || Math.abs(from - next) < 2) return;
      running?.cancel();
      const anim = box.animate([{ height: `${from}px` }, { height: `${next}px` }], { duration: 340, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
      running = anim;
      box.style.overflow = "clip";
      const done = () => {
        if (running !== anim) return;
        running = null;
        box.style.overflow = "";
      };
      anim.finished.then(done, done);
    });
    ro.observe(content);
    return () => {
      ro.disconnect();
      running?.cancel();
      box.style.overflow = "";
    };
  }, []);

  return (
    // The clip margin leaves room for focus rings while the height moves.
    <div ref={outer} className={cn("[overflow-clip-margin:6px]", className)}>
      {/* flow-root keeps children's margins inside, so the measured height is the real one. */}
      <div ref={inner} className="flow-root">
        {children}
      </div>
    </div>
  );
}
