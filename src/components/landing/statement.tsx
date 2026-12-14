"use client";

import { useEffect, useRef } from "react";

const TEXT =
  "Folio is a lending library you join by plan. Find a title, take it home, and always know three things: what you have, when it’s due, and what you owe.";

/** Words fill in from faint to full as the paragraph scrolls through the middle of the screen. */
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
          { opacity: 0.18 },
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
    <div className="mx-auto max-w-[56rem]">
      {/* A single line of foil, the way a bookplate starts. */}
      <span aria-hidden="true" className="mb-10 block h-px w-14 bg-brass sm:mb-12" />
      <p
        ref={ref}
        className="font-heading text-[1.875rem] font-normal leading-[1.3] tracking-[-0.015em] text-ink text-pretty sm:text-[2.5rem] sm:leading-[1.25] lg:text-[3.125rem] lg:leading-[1.2]"
      >
        {TEXT.split(" ").map((word, i) => (
          <span key={i}>{word} </span>
        ))}
      </p>
    </div>
  );
}
