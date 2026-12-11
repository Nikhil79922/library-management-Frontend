"use client";

import { useEffect, useRef } from "react";

const TEXT =
  "Donrifa is a lending library you join by plan. Find a title, take it home, and always know three things: what you have, when it’s due, and what you owe.";

/** Words darken from pencil to ink as the paragraph scrolls through the middle of the screen. */
export function Statement() {
  const ref = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let revert = () => {};
    let cancelled = false;
    void Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(([{ gsap }, { ScrollTrigger }]) => {
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);
      const ctx = gsap.context(() => {
        gsap.fromTo(
          el.querySelectorAll("span"),
          { opacity: 0.16 },
          { opacity: 1, stagger: 0.1, ease: "none", scrollTrigger: { trigger: el, start: "top 78%", end: "bottom 48%", scrub: true } },
        );
      });
      revert = () => ctx.revert();
    });
    return () => {
      cancelled = true;
      revert();
    };
  }, []);

  return (
    <p ref={ref} className="max-w-[24ch] font-display text-[2.5rem] leading-[1.08] text-ink sm:text-6xl lg:text-[5.5rem] lg:leading-[1.02]">
      {TEXT.split(" ").map((word, i) => (
        <span key={i}>{word} </span>
      ))}
    </p>
  );
}
