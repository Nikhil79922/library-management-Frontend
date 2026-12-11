"use client";

import { useEffect } from "react";

/**
 * Inertial wheel scrolling (Lenis). Mouse and trackpad only: touch already scrolls with its own
 * physics. Off under reduced motion, and paused while a dialog holds the scroll lock.
 */
export function SmoothScroll() {
  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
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
      stop = () => lenis.destroy();
    });
    return () => {
      cancelled = true;
      stop();
    };
  }, []);
  return null;
}
