"use client";

import { useEffect, useRef } from "react";
import { BookCover } from "@/components/book/book-cover";
import { Badge, type Tone } from "@/components/ui/misc";

/*
 * A loan, start to finish, as four full-screen panels in book-cloth colours.
 *
 * Without the scroll animation (reduced motion, no script, or before GSAP has loaded) the panels simply
 * stack, one screen each. Once GSAP is ready the section is marked `data-pinned`: it becomes a tall track
 * with a sticky stage (no scroll hijacking), and scrolling wipes each panel up over the one before.
 * Each step rests fully in view for a stretch of scrolling before the next one comes, so a reader who
 * stops scrolling always sees one whole step, never two half ones. The wipe is a panel moving up inside
 * a clipping box moving the other way, so nothing is repainted as you scroll.
 */

/** Scroll the timeline spends on each wipe, on each rest between wipes, and at either end. */
const WIPE = 1;
const REST = 0.7;
const EDGE = 0.35;

/** A loan record as the app shows it: a small paper slip, tilted a little, on the cloth. */
function Slip({ title, date, note, rows, stamp, tone = "accent" }: { title: string; date: string; note: string; rows: Array<[string, string]>; stamp?: string; tone?: Tone }) {
  return (
    <div className="light w-[min(21rem,78vw)] -rotate-2 overflow-hidden rounded-xl border border-rule bg-surface text-ink shadow-[0_40px_80px_-30px_rgba(0,0,0,.75)] lg:w-[min(28rem,36vw)]">
      <div className="flex items-center justify-between gap-3 border-b border-rule px-5 py-3 lg:px-7 lg:py-4">
        <p className="text-sm font-medium text-ink-soft lg:text-base">{title}</p>
        {stamp && <Badge tone={tone}>{stamp}</Badge>}
      </div>
      <div className="px-5 pb-4 pt-4 lg:px-7 lg:pb-6 lg:pt-6">
        <p className="font-heading text-5xl font-medium leading-none tracking-[-0.02em] tnum lg:text-6xl">{date}</p>
        <p className="mt-2 text-sm text-muted lg:text-base">{note}</p>
      </div>
      <div className="divide-y divide-rule border-t border-rule px-5 lg:px-7">
        {rows.map(([a, b]) => (
          <p key={a} className="flex h-11 items-center justify-between gap-4 text-sm tnum lg:h-13 lg:text-base">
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
    body: "Search by title, author, ISBN or publisher. Every book shows how many copies are on the shelf right now.",
    cloth: "#102a4c",
    art: (
      <div className="flex w-[min(50rem,84vw)] max-h-full items-end justify-center">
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
    body: "Choose how many days you need, up to your plan’s limit. Your due date is set the moment you borrow.",
    cloth: "#24224d",
    art: <Slip title="Date due" date="24 Mar" note="in 21 days" rows={[["Borrowed", "3 Mar"], ["Loan", "21 days"]]} stamp="On loan" />,
  },
  {
    title: "Keep it longer",
    body: "Need more time? Renew the loan from your account before it falls due, and the date moves on.",
    cloth: "#0e3a3d",
    art: <Slip title="Date due" date="31 Mar" note="after renewing" rows={[["Borrowed", "3 Mar"], ["Was due", "24 Mar"]]} stamp="Renewed" />,
  },
  {
    title: "Bring it back",
    body: "Return it to the desk. If it came back late, pay the fine online and you can borrow again.",
    cloth: "#1e2533",
    art: <Slip title="Receipt" date="₹0" note="owing" rows={[["Late fine", "₹20"], ["Paid online", "₹20"]]} stamp="Returned" tone="ok" />,
  },
];

export function Chapters() {
  const track = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = track.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let revert = () => {};
    let cancelled = false;
    void Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(
      ([{ gsap }, { ScrollTrigger }]) => {
        if (cancelled) return;
        gsap.registerPlugin(ScrollTrigger);
        // Pin first, then build: the timeline sets every later panel below the stage before the next paint.
        el.setAttribute("data-pinned", "");
        const ctx = gsap.context(() => {
          const panels = gsap.utils.toArray<HTMLElement>("[data-panel]", el);
          const marks = gsap.utils.toArray<HTMLElement>("[data-step]", el);
          const starts = panels.slice(1).map((_, k) => EDGE + k * (WIPE + REST));
          const tl = gsap.timeline({
            defaults: { duration: WIPE, ease: "none" },
            scrollTrigger: { trigger: el, start: "top top", end: "bottom bottom", scrub: 0.6 },
            onUpdate() {
              // The step changes halfway through its wipe.
              const t = this.time();
              const step = starts.filter((s) => t >= s + WIPE / 2).length;
              marks.forEach((m, i) => m.toggleAttribute("data-on", i <= step));
            },
          });
          panels.forEach((panel, i) => {
            if (i === 0) return;
            const at = starts[i - 1];
            const prev = panels[i - 1];
            tl.fromTo(panel, { y: 0, yPercent: 100 }, { y: 0, yPercent: 0, ease: "power2.inOut" }, at)
              .fromTo(panel.firstElementChild, { y: 0, yPercent: -100 }, { y: 0, yPercent: 0, ease: "power2.inOut" }, at)
              .fromTo(panel.querySelector("[data-art]"), { yPercent: 34, scale: 1.14 }, { yPercent: 0, scale: 1, ease: "power2.out" }, at)
              .to(prev.querySelector("[data-art]"), { yPercent: -22 }, at)
              // Words never overlap: the old ones leave as the wipe starts, the new ones come once the panel has nearly settled.
              .to(prev.querySelector("[data-copy]"), { yPercent: -30, opacity: 0, duration: 0.25, ease: "power1.in" }, at)
              .fromTo(panel.querySelector("[data-copy]"), { opacity: 0 }, { opacity: 1, duration: 0.35, ease: "power1.out" }, at + 0.5)
              .fromTo(panel.querySelector("[data-title]"), { yPercent: 70 }, { yPercent: 0, duration: 0.5, ease: "power2.out" }, at + 0.5);
          });
          tl.to({}, { duration: EDGE });
        }, el);
        ScrollTrigger.refresh();
        revert = () => {
          ctx.revert();
          el.removeAttribute("data-pinned");
        };
      },
      () => {
        /* GSAP didn't load: the steps stay stacked, each a screen of its own. */
      },
    );
    return () => {
      cancelled = true;
      revert();
    };
  }, []);

  return (
    <section ref={track} aria-label="How borrowing works" className="group/track relative data-pinned:h-[420vh]">
      <div className="text-white group-data-pinned/track:sticky group-data-pinned/track:top-0 group-data-pinned/track:h-dvh group-data-pinned/track:overflow-hidden">
        {CHAPTERS.map((c, i) => (
          <article
            key={c.title}
            data-panel=""
            className="group-data-pinned/track:absolute group-data-pinned/track:inset-0 group-data-pinned/track:overflow-hidden group-data-pinned/track:will-change-transform"
          >
            <div
              className="flex min-h-dvh flex-col justify-between gap-8 px-5 pb-10 pt-24 short:pb-5 short:pt-14 sm:px-8 sm:pb-14 group-data-pinned/track:h-full group-data-pinned/track:min-h-0 group-data-pinned/track:will-change-transform"
              style={{
                backgroundColor: c.cloth,
                backgroundImage: "radial-gradient(110% 90% at 72% 18%, rgba(255,255,255,.08), transparent 55%, rgba(0,0,0,.4))",
              }}
            >
              <div className="flex min-h-0 flex-1 items-center justify-center short:absolute short:inset-y-0 short:right-[4vw] lg:justify-end lg:pr-[6vw]">
                <div data-art="" className="short:[zoom:0.6]">
                  {c.art}
                </div>
              </div>
              <div data-copy="" className="relative z-10 mx-auto mt-auto flex w-full max-w-[76rem] flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
                <div>
                  <p className="mb-2 text-sm font-medium text-white/70 sm:mb-3 sm:text-base">Step {i + 1}</p>
                  <h2 className="overflow-hidden pb-[0.14em] font-heading text-[2.75rem] font-medium leading-[1.05] tracking-[-0.025em] short:text-4xl sm:text-6xl lg:text-7xl">
                    <span data-title="" className="block">
                      {c.title}
                    </span>
                  </h2>
                </div>
                <p className="max-w-[38ch] text-pretty text-base leading-7 text-white/85 short:text-sm sm:text-lg sm:leading-8 lg:pb-3">{c.body}</p>
              </div>
            </div>
          </article>
        ))}
        {/* Where you are in the four steps; only while the stage is pinned. */}
        <div
          aria-hidden="true"
          className="absolute left-5 top-24 hidden items-center gap-4 text-sm font-medium text-white/80 short:top-6 group-data-pinned/track:flex sm:left-[max(2rem,calc((100%-76rem)/2))]"
        >
          <span>How borrowing works</span>
          <span className="flex gap-1.5">
            {CHAPTERS.map((c, i) => (
              <span key={c.title} data-step="" data-on={i === 0 ? "" : undefined} className="h-0.5 w-6 rounded-full bg-white/25 transition-colors duration-300 data-on:bg-white" />
            ))}
          </span>
        </div>
      </div>
    </section>
  );
}
