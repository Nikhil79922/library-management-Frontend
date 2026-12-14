"use client";

import { Suspense, useEffect } from "react";
import { usePathname } from "next/navigation";
import { useSession } from "@/lib/auth/use-session";
import { setScroller, settleScroll } from "@/lib/scroll";

/**
 * Inertial wheel scrolling (Lenis). Mouse and trackpad only: touch already scrolls with its own
 * physics. Off under reduced motion and for staff, whose long tables want the browser's own scrolling,
 * and paused while a dialog holds the scroll lock.
 */
export function SmoothScroll() {
  const { canManage } = useSession();
  useEffect(() => {
    if (canManage || !window.matchMedia("(pointer: fine)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let stop = () => {};
    let cancelled = false;
    void import("lenis").then(({ default: Lenis }) => {
      if (cancelled) return;
      const lenis = new Lenis({
        autoRaf: true,
        lerp: 0.11,
        anchors: true,
        prevent: () => document.body.hasAttribute("data-scroll-locked"),
      });
      setScroller(lenis);
      stop = () => {
        setScroller(null);
        lenis.destroy();
      };
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, [canManage]);
  return (
    <Suspense fallback={null}>
      <SettleOnRoute />
    </Suspense>
  );
}

/** A new page starts where Next.js puts it, rather than carrying on with the last page's glide. */
function SettleOnRoute() {
  const pathname = usePathname();
  useEffect(() => settleScroll(), [pathname]);
  return null;
}
