"use client";

import { useEffect, useRef } from "react";
import { BookCover } from "@/components/book/book-cover";

/*
 * A loan, start to finish, as four full-screen panels bound in book cloth. Each wipes up over the
 * one before while the old panel's contents slide away. The section is a tall track with a sticky
 * stage (no scroll hijacking); GSAP only maps scroll position onto the wipe. The wipe is a panel
 * moving up inside a clipping box moving the other way, so nothing is repainted as you scroll.
 */

function Slip({ title = "Date due", rows, stamp }: { title?: string; rows: Array<[string, string]>; stamp?: string }) {
  return (
    <div className="relative w-[min(23rem,80vw)] rotate-[-3deg] bg-[#f3eee0] px-6 pb-20 pt-6 lg:w-[min(34rem,42vw)] lg:px-10 lg:pb-32 lg:pt-9 lg:text-xl text-[#1b1813] shadow-[0_40px_60px_-30px_rgba(0,0,0,.8)]">
      <p className="border-b-2 border-[#1b1813] pb-2 font-display text-4xl lg:pb-4 lg:text-6xl">{title}</p>
      {rows.map(([a, b], i) => (
        <p key={i} className="flex h-11 items-center justify-between border-b lg:h-16 border-[#1b1813]/25 tnum">
          <span>{a}</span>
          <span>{b}</span>
        </p>
      ))}
      {stamp && (
        <span className="absolute bottom-5 right-6 rotate-[-7deg] border-2 border-[#a3302a] px-4 pb-1 font-display text-3xl text-[#a3302a] lg:bottom-9 lg:right-10 lg:text-5xl">{stamp}</span>
      )}
    </div>
  );
}

const CHAPTERS = [
  {
    title: "Find it",
    body: "Search by title, author, ISBN or publisher. Every record shows how many copies are on the shelf right now.",
    cloth: "#16382b",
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
    cloth: "#5a1f2b",
    art: <Slip rows={[["Checked out", "3 Mar"], ["Loan", "21 days"], ["Due back", "24 Mar"]]} stamp="24 Mar" />,
  },
  {
    title: "Keep it longer",
    body: "Not finished? Renew twice, seven days each time, as long as nothing is overdue.",
    cloth: "#1c2e4d",
    art: <Slip rows={[["Due back", "24 Mar"], ["First renewal", "31 Mar"], ["Second renewal", "7 Apr"]]} stamp="+7 days" />,
  },
  {
    title: "Bring it back",
    body: "A late book costs ₹5 a day and never more than ₹500. Pay online and you’re borrowing again.",
    cloth: "#6d4a14",
    art: <Slip title="Receipt" rows={[["4 days late", "₹20"], ["Paid online", "₹20"], ["Owing", "₹0"]]} stamp="Returned" />,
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
      <div className="text-[#f4efe2] motion-safe:sticky motion-safe:top-0 motion-safe:h-dvh motion-safe:overflow-hidden">
        {CHAPTERS.map((c, i) => (
          <article
            key={c.title}
            data-panel=""
            className={`motion-safe:absolute motion-safe:inset-0 motion-safe:overflow-hidden motion-safe:will-change-transform ${i > 0 ? "motion-safe:[transform:translateY(100%)]" : ""}`}
          >
            <div
              className={`flex min-h-dvh flex-col justify-between gap-8 px-5 pb-10 pt-24 short:pb-5 short:pt-14 sm:px-10 sm:pb-14 lg:px-14 motion-safe:h-full motion-safe:min-h-0 motion-safe:will-change-transform ${i > 0 ? "motion-safe:[transform:translateY(-100%)]" : ""}`}
              style={{
                backgroundColor: c.cloth,
                backgroundImage:
                  "radial-gradient(120% 90% at 70% 20%, rgba(255,255,255,.10), transparent 55%, rgba(0,0,0,.45)), repeating-linear-gradient(0deg, rgba(255,255,255,.035) 0 1px, transparent 1px 3px), repeating-linear-gradient(90deg, rgba(0,0,0,.10) 0 1px, transparent 1px 3px)",
              }}
            >
              <div className="flex min-h-0 flex-1 items-center justify-center short:absolute short:inset-y-0 short:right-[4vw] lg:justify-end lg:pr-[6vw]">
                <div data-art="" className="short:[zoom:0.6]">{c.art}</div>
              </div>
              <div data-copy="" className="relative z-10 mt-auto flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
                <h2 className="overflow-hidden pb-[0.12em] font-display text-[3.5rem] leading-[0.95] sm:text-8xl short:text-6xl lg:text-[9.5rem]">
                  <span data-title="" className="block">
                    {c.title}
                  </span>
                </h2>
                <p className="max-w-[38ch] text-lg short:text-base leading-relaxed text-[#f4efe2]/85 lg:pb-5">{c.body}</p>
              </div>
            </div>
          </article>
        ))}
        <div aria-hidden="true" className="absolute left-5 top-24 hidden short:top-6 items-center gap-4 text-sm tnum motion-safe:flex sm:left-10 lg:left-14">
          <span>
            <span data-count="">1</span> / {CHAPTERS.length}
          </span>
          <span className="relative h-px w-28 bg-white/25">
            <span data-bar="" className="absolute inset-0 origin-left bg-white" style={{ transform: "scaleX(0.02)" }} />
          </span>
        </div>
      </div>
    </section>
  );
}
