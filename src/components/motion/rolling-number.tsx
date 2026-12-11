"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const DIGITS = "0123456789";

/**
 * A figure whose digits roll into place like an odometer the first time it is seen.
 * Screen readers get the plain value; the reel is decorative.
 */
export function RollingNumber({ value, className }: { value: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setSeen(true);
        io.disconnect();
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <span ref={ref} className={cn("inline-flex leading-none tnum", className)}>
      <span className="sr-only">{value}</span>
      {[...value].map((ch, i) =>
        DIGITS.includes(ch) ? (
          <span key={i} aria-hidden="true" className="inline-block h-[1.06em] overflow-hidden">
            <span
              className="block transition-transform duration-[1600ms] ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{ transform: `translateY(-${seen ? Number(ch) * 10 : 0}%)`, transitionDelay: `${i * 90}ms` }}
            >
              {[...DIGITS].map((d) => (
                <span key={d} className="block h-[1.06em] leading-[1.06em]">
                  {d}
                </span>
              ))}
            </span>
          </span>
        ) : (
          <span key={i} aria-hidden="true" className="leading-[1.06em]">
            {ch}
          </span>
        ),
      )}
    </span>
  );
}
