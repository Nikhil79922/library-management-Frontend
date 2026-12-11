"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * The reading lamp: a pool of warm light over whatever is inside, everything else in the dark.
 * It follows the pointer with a little inertia; with no pointer (touch, or before the first move)
 * it wanders slowly on its own. Under reduced motion it stays put.
 */
export function Lamp({
  children,
  className,
  rest = [0.68, 0.42],
}: {
  children: React.ReactNode;
  className?: string;
  /** Where the lamp hangs when still, as fractions of the box. */
  rest?: [number, number];
}) {
  const box = useRef<HTMLDivElement>(null);
  const [rx, ry] = rest;

  useEffect(() => {
    const el = box.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let x = rx;
    let y = ry;
    let target: [number, number] | null = null;
    let raf = 0;
    let visible = false;

    const tick = (t: number) => {
      const [tx, ty] = target ?? [rx + Math.sin(t / 2600) * 0.16, ry + Math.cos(t / 3400) * 0.14];
      x += (tx - x) * 0.07;
      y += (ty - y) * 0.07;
      el.style.setProperty("--lx", `${(x * 100).toFixed(2)}%`);
      el.style.setProperty("--ly", `${(y * 100).toFixed(2)}%`);
      raf = visible ? requestAnimationFrame(tick) : 0;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = el.getBoundingClientRect();
      target = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
    };
    const onLeave = () => {
      target = null;
    };
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !raf) raf = requestAnimationFrame(tick);
    });

    io.observe(el);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, [rx, ry]);

  return (
    <div
      ref={box}
      className={cn("lamp relative overflow-hidden bg-[#0a0a09]", className)}
      style={{ "--lx": `${rx * 100}%`, "--ly": `${ry * 100}%` } as React.CSSProperties}
    >
      {children}
    </div>
  );
}
