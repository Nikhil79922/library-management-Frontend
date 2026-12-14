"use client";

import { useEffect, useRef } from "react";
import { BookCover } from "@/components/book/book-cover";
import { Badge, type Tone } from "@/components/ui/misc";

/*
 * A loan, start to finish, as four full-screen dark panels. Each wipes up over the
 * one before while the old panel's contents slide away. The section is a tall track with a sticky
 * stage (no scroll hijacking); GSAP only maps scroll position onto the wipe. The wipe is a panel
 * moving up inside a clipping box moving the other way, so nothing is repainted as you scroll.
 */

/** A loan record as the app shows it: a small light card, tilted a little, in a dark panel. */
function Slip({ title = "Date due", rows, stamp, tone = "accent" }: { title?: string; rows: Array<[string, string]>; stamp?: string; tone?: Tone }) {
  return (
    <div className="light w-[min(22rem,80vw)] -rotate-2 overflow-hidden rounded-xl border border-rule bg-surface text-ink shadow-[0_40px_80px_-30px_rgba(0,0,0,.75)] lg:w-[min(30rem,38vw)]">
      <div className="flex items-center justify-between gap-3 border-b border-rule px-5 py-3.5 lg:px-7 lg:py-5">
        <p className="text-base font-semibold lg:text-xl">{title}</p>
        {stamp && (
          <Badge tone={tone} className="lg:px-2.5 lg:py-0.5 lg:text-sm">
            {stamp}
          </Badge>
        )}
      </div>
      <div className="divide-y divide-rule px-5 pb-1 lg:px-7">
        {rows.map(([a, b], i) => (
          <p key={i} className="flex h-11 items-center justify-between gap-4 text-sm tnum lg:h-14 lg:text-base">
            <span className="text-muted">{a}</span>
            <span className="font-medium">{b}</span>
          </p>
        ))}
      </div>
    </div>
  );
}

const CHAPTERS = [
  {
    title: "Find it",
    body: "Search by title, author, ISBN or publisher. Every record shows how many copies are on the shelf right now.",
    cloth: "#102a4c",
    art: (
      <div className="flex w-[min(52rem,86vw)] max-h-full items-end justify-center">
        {[
          ["Persuasion", "Jane Austen", "p1", "rotate-[-9deg] translate-y-6"],
          ["Moby-Dick", "Herman Melville", "p7", "z-10 scale-110"],
          ["The Odyssey", "Homer", "p4", "rotate-[8deg] translate-y-5"],
        ].map(([t, a, seed, cls]) => (
          <div key={t} className={`-mx-3 w-1/3 ${cls}`}>
            <BookCover title={t} author={a} seed={seed} />
          </div>
        ))}
      </div>
    ),
  },
  {
    title: "Borrow it",
    body: "Choose a loan of 5 to 50 days. Your due date is set the moment you check out.",
    cloth: "#24224d",
    art: <Slip rows={[["Checked out", "3 Mar"], ["Loan", "21 days"], ["Due back", "24 Mar"]]} stamp="Due 24 Mar" />,
  },
  {
    title: "Keep it longer",
    body: "Not finished? Renew twice, seven days each time, as long as nothing is overdue.",
    cloth: "#0e3a3d",
    art: <Slip title="Renewals" rows={[["Due back", "24 Mar"], ["First renewal", "31 Mar"], ["Second renewal", "7 Apr"]]} stamp="+7 days" />,
  },
  {
    title: "Bring it back",
    body: "A late book costs ₹5 a day and never more than ₹500. Pay online and you’re borrowing again.",
    cloth: "#1e2533",
    art: <Slip title="Receipt" rows={[["4 days late", "₹20"], ["Paid online", "₹20"], ["Owing", "₹0"]]} stamp="Returned" tone="ok" />,
  },
];

export function Chapters() {
  const track = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = track.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let revert = () => {};
    let cancelled = false;
    void Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(([{ gsap }, { ScrollTrigger }]) => {
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);
      const ctx = gsap.context(() => {
        const panels = gsap.utils.toArray<HTMLElement>("[data-panel]", el);
        const count = el.querySelector<HTMLElement>("[data-count]");
        const bar = el.querySelector<HTMLElement>("[data-bar]");
        const tl = gsap.timeline({
          defaults: { duration: 1, ease: "none" },
          scrollTrigger: {
            trigger: el,
            start: "top top",
            end: "bottom bottom",
            scrub: 0.6,
            onUpdate: ({ progress }) => {
              const n = Math.min(panels.length, Math.round(progress * (panels.length - 1)) + 1);
              if (count) count.textContent = String(n);
              if (bar) bar.style.transform = `scaleX(${Math.max(0.02, progress)})`;
            },
          },
        });
        panels.forEach((panel, i) => {
          if (i === 0) return;
          const at = i - 1;
          const prev = panels[i - 1];
          tl.fromTo(panel, { y: 0, yPercent: 100 }, { y: 0, yPercent: 0, ease: "power2.inOut" }, at)
            .fromTo(panel.firstElementChild, { y: 0, yPercent: -100 }, { y: 0, yPercent: 0, ease: "power2.inOut" }, at)
            .fromTo(panel.querySelector("[data-art]"), { yPercent: 34, scale: 1.14 }, { yPercent: 0, scale: 1, ease: "power2.out" }, at)
            .fromTo(panel.querySelector("[data-title]"), { yPercent: 70 }, { yPercent: 0, ease: "power2.out" }, at)
            .to(prev.querySelector("[data-art]"), { yPercent: -22 }, at)
            .to(prev.querySelector("[data-copy]"), { yPercent: -30, opacity: 0, duration: 0.7 }, at);
        });
      }, el);
      revert = () => ctx.revert();
    });
    return () => {
      cancelled = true;
      revert();
    };
  }, []);

  return (
    <section ref={track} aria-label="How borrowing works" className="relative motion-safe:h-[420vh]">
      <div className="text-white motion-safe:sticky motion-safe:top-0 motion-safe:h-dvh motion-safe:overflow-hidden">
        {CHAPTERS.map((c, i) => (
          <article
            key={c.title}
            data-panel=""
            className={`motion-safe:absolute motion-safe:inset-0 motion-safe:overflow-hidden motion-safe:will-change-transform ${i > 0 ? "motion-safe:[transform:translateY(100%)]" : ""}`}
          >
            <div
              className={`flex min-h-dvh flex-col justify-between gap-8 px-5 pb-10 pt-24 short:pb-5 short:pt-14 sm:px-8 sm:pb-14 motion-safe:h-full motion-safe:min-h-0 motion-safe:will-change-transform ${i > 0 ? "motion-safe:[transform:translateY(-100%)]" : ""}`}
              style={{
                backgroundColor: c.cloth,
                backgroundImage: "radial-gradient(110% 90% at 72% 18%, rgba(255,255,255,.09), transparent 55%, rgba(0,0,0,.4))",
              }}
            >
              <div className="flex min-h-0 flex-1 items-center justify-center short:absolute short:inset-y-0 short:right-[4vw] lg:justify-end lg:pr-[6vw]">
                <div data-art="" className="short:[zoom:0.6]">{c.art}</div>
              </div>
              <div data-copy="" className="relative z-10 mx-auto mt-auto flex w-full max-w-[76rem] flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
                <div>
                  <p className="mb-2 text-sm font-medium text-white/60 sm:mb-3">Step {i + 1}</p>
                  <h2 className="overflow-hidden pb-[0.16em] text-[2.75rem] font-semibold leading-[1.02] tracking-[-0.04em] sm:text-6xl short:text-4xl lg:text-7xl">
                    <span data-title="" className="block">
                      {c.title}
                    </span>
                  </h2>
                </div>
                <p className="max-w-[40ch] text-base leading-7 text-white/80 short:text-sm sm:text-lg sm:leading-8 lg:pb-2">{c.body}</p>
              </div>
            </div>
          </article>
        ))}
        <div aria-hidden="true" className="absolute left-5 top-24 hidden items-center gap-4 text-sm font-medium text-white/80 tnum short:top-6 motion-safe:flex sm:left-[max(2rem,calc((100%-76rem)/2))]">
          <span>
            <span data-count="">1</span> / {CHAPTERS.length}
          </span>
          <span className="relative h-0.5 w-28 overflow-hidden rounded-full bg-white/20">
            <span data-bar="" className="absolute inset-0 origin-left rounded-full bg-white" style={{ transform: "scaleX(0.02)" }} />
          </span>
        </div>
      </div>
    </section>
  );
}
