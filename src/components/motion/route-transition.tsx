"use client";

import { Suspense, useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";

const KEYFRAMES: Keyframe[] = [
  { opacity: 0, transform: "translateY(6px)" },
  { opacity: 1, transform: "none" },
];
const TIMING: KeyframeAnimationOptions = { duration: 220, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" };

/**
 * Lets each new page settle in when the pathname changes.
 *
 * - Never delays navigation: the new page is already committed; it only fades up 6px.
 * - Nothing remounts: children are not keyed, so page state and the DOM are left alone
 *   (search-param changes such as catalogue filters don't animate at all).
 * - Opacity and transform only, run through the Web Animations API on the compositor, with
 *   no fill, so no transform lingers to create a containing block or stacking context.
 * - The pathname read sits in its own Suspense leaf (Cache Components), rendering nothing.
 */
export function RouteTransition({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div ref={ref} className={className}>
      {children}
      <Suspense fallback={null}>
        <PathnameAnimator target={ref} />
      </Suspense>
    </div>
  );
}

function PathnameAnimator({ target }: { target: React.RefObject<HTMLDivElement | null> }) {
  const pathname = usePathname();
  const previous = useRef<string | null>(null);
  const running = useRef<Animation | null>(null);

  // Layout effect: starts before the browser paints the new page, so there's no full-opacity frame first.
  useLayoutEffect(() => {
    const prev = previous.current;
    previous.current = pathname;
    const el = target.current;
    if (prev === null || prev === pathname || !el || typeof el.animate !== "function") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    running.current?.cancel();
    running.current = el.animate(KEYFRAMES, TIMING);
  }, [pathname, target]);

  return null;
}
