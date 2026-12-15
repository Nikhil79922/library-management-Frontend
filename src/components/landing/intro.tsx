"use client";

import { useEffect, useRef, useState } from "react";
import { Mark } from "@/components/brand";

const DURATION = 2100;

/**
 * Opening titles, once per browser session. The markup is in the server HTML so nothing flashes
 * first; the boot script in the root layout hides it on repeat visits (html.intro-seen).
 * Skippable by button, key press or scroll, and absent under reduced motion (see globals.css).
 */
export function Intro() {
  const ref = useRef<HTMLDivElement>(null);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const el = ref.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!el || root.classList.contains("intro-seen") || reduced) {
      root.classList.add("intro-seen");
      return;
    }

    let finished = false;
    root.style.overflow = "hidden";

    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      removeListeners();
      root.style.overflow = "";
      root.classList.add("intro-out"); // the headline starts rising as the titles lift
      try {
        sessionStorage.setItem("Folio-intro", "1");
      } catch {
        /* storage blocked: it plays again next time */
      }
      const lift = el.animate(
        [{ transform: "none" }, { transform: "translateY(-100%)" }],
        { duration: 1000, easing: "cubic-bezier(0.76,0,0.24,1)", fill: "forwards" },
      );
      void lift.finished.then(() => {
        root.classList.add("intro-seen");
        setGone(true);
      }, () => {});
    };

    const timer = setTimeout(finish, DURATION);
    const onKey = (e: KeyboardEvent) => e.key !== "Tab" && finish();
    const onClick = (e: Event) => (e.target as Element).closest("[data-skip]") && finish();
    const removeListeners = () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("wheel", finish);
      window.removeEventListener("touchmove", finish);
      el.removeEventListener("click", onClick);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("wheel", finish, { passive: true });
    window.addEventListener("touchmove", finish, { passive: true });
    el.addEventListener("click", onClick);

    return () => {
      clearTimeout(timer);
      removeListeners();
      root.style.overflow = "";
    };
  }, []);

  if (gone) return null;

  return (
    <div ref={ref} className="intro dark fixed inset-0 z-[80] flex flex-col items-center justify-center bg-paper text-ink">
      <div aria-hidden="true" className="flex flex-col items-center gap-5">
        <Mark className="intro-mark size-12 sm:size-14" />
        <p className="line-mask font-heading text-[2.75rem] font-medium leading-none tracking-[-0.02em] sm:text-6xl">
          <span className="[animation-delay:500ms]">Folio</span>
        </p>
      </div>
      <button
        type="button"
        data-skip=""
        className="absolute bottom-12 right-5 inline-flex h-9 items-center rounded-md border border-rule-strong px-4 text-sm font-medium text-ink-soft transition-colors hover:bg-sunk hover:text-ink sm:right-10 pointer-coarse:h-11"
      >
        Skip
      </button>
      <span aria-hidden="true" className="absolute inset-x-5 bottom-7 h-0.5 overflow-hidden rounded-full bg-rule sm:inset-x-10">
        <span className="intro-progress absolute inset-0 origin-left bg-accent" />
      </span>
    </div>
  );
}
