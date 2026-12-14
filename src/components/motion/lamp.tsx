"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/** `.lamp-light` is twice the size of its box and hangs from the middle, so half its own width is the whole box. */

/**
 * A soft, neutral spotlight in place of the stylesheet's warm one: the page's own dark tones, with a
 * faint wash of its text colour where the light falls. Painted once; it only ever moves.
 */
const place = (x: number, y: number) => `translate3d(${((x - 0.5) * 50).toFixed(3)}%, ${((y - 0.5) * 50).toFixed(3)}%, 0)`;

/**
 * The reading lamp: a pool of light over whatever is inside, everything else in the dark. The box always
 * uses the dark theme, so it reads as a picture whichever theme the page is in.
 * It follows the pointer with a little inertia; with no pointer (touch, or before the first move)
 * it wanders slowly on its own. Under reduced motion it stays put.
 *
 * The light is one pre-painted layer that only moves by transform, so following the pointer never repaints.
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
  const light = useRef<HTMLSpanElement>(null);
  const [rx, ry] = rest;

  useEffect(() => {
    const el = box.current;
    const lit = light.current;
    if (!el || !lit || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let x = rx;
    let y = ry;
    let target: [number, number] | null = null;
    let raf = 0;
    let visible = false;

    const tick = (t: number) => {
      const [tx, ty] = target ?? [rx + Math.sin(t / 2600) * 0.16, ry + Math.cos(t / 3400) * 0.14];
      x += (tx - x) * 0.07;
      y += (ty - y) * 0.07;
      lit.style.transform = place(x, y);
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
    <div ref={box} className={cn("dark relative overflow-hidden bg-paper text-ink", className)}>
      {children}
      <span ref={light} aria-hidden="true" className="lamp-light" style={{ transform: place(rx, ry) }} />
    </div>
  );
}
