import Link from "next/link";
import { Logo } from "@/components/brand";
import { Chapters } from "@/components/landing/chapters";
import { Intro } from "@/components/landing/intro";
import { LandingPlans } from "@/components/landing/plans";
import { SpineWall } from "@/components/landing/spine-wall";
import { Statement } from "@/components/landing/statement";
import { Lamp } from "@/components/motion/lamp";
import { RollingNumber } from "@/components/motion/rolling-number";
import { ButtonLink } from "@/components/ui/button";
import { Lines } from "@/components/ui/misc";

const gutter = "mx-auto max-w-[92rem] px-5 sm:px-10 lg:px-14";

/** Public-domain works and the year each first appeared. */
const TICKER = [
  ["The Iliad", "c. 750 BC"], ["Meditations", "c. 180"], ["Don Quixote", "1605"], ["Candide", "1759"],
  ["Frankenstein", "1818"], ["Jane Eyre", "1847"], ["Moby-Dick", "1851"], ["Walden", "1854"],
  ["Middlemarch", "1871"], ["Anna Karenina", "1878"], ["Dracula", "1897"], ["Gitanjali", "1910"],
];

const FIGURES = [
  { value: "50", unit: "days", label: "The longest you can keep a book" },
  { value: "2", unit: "renewals", label: "On every loan, seven days each" },
  { value: "500", unit: "rupees", label: "The most a late fine can reach" },
];

export default function LandingPage() {
  return (
    <div className="dark overflow-x-clip bg-paper text-ink">
      <noscript>
        <style>{".intro{display:none!important}"}</style>
      </noscript>
      <Intro />

      <header className="absolute inset-x-0 top-0 z-20">
        <div className={`${gutter} flex h-20 items-center justify-between gap-4`}>
          <Logo />
          <nav aria-label="Main" className="flex items-center gap-2 sm:gap-3">
            <a href="#membership" className="caps draw-link hidden px-1 py-1 sm:mr-4 sm:inline-block">
              Membership
            </a>
            <ButtonLink href="/login" variant="ghost">
              Sign in
            </ButtonLink>
            <ButtonLink href="/register" variant="secondary" className="hidden sm:inline-flex">
              Join
            </ButtonLink>
          </nav>
        </div>
      </header>

      <main>
        <Lamp className="hero flex min-h-[max(100svh,36rem)] short:min-h-[26rem] flex-col justify-end">
          <SpineWall rows={5} />
          {/* Shade behind the words; on phones they cover most of the wall. */}
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 z-[1] h-[88%] bg-linear-to-t from-[#0a0a09] via-[#0a0a09]/75 via-60% to-transparent sm:h-2/3 sm:via-[#0a0a09]/35" />
          <div className={`${gutter} relative z-10 w-full pb-10 pt-32 sm:pb-14 short:pb-6 short:pt-20`}>
            <h1 className="font-display text-[clamp(3.5rem,min(13.2vw,23svh),14rem)] leading-[0.86] tracking-[-0.035em] text-ink [text-shadow:0_4px_60px_rgba(0,0,0,.7)]">
              <Lines lines={["Every shelf,", <em key="b">one membership.</em>]} start={2} />
            </h1>
            <div className="mt-8 flex flex-col gap-7 sm:mt-10 short:mt-5 sm:flex-row sm:items-end sm:justify-between">
              <p className="max-w-[44ch] text-lg leading-relaxed text-ink-soft [text-shadow:0_1px_20px_rgba(0,0,0,.9)]">
                Join a plan, borrow from the whole catalogue, and keep your loans, renewals and fines in one place.
              </p>
              <div className="flex flex-wrap gap-3">
                <ButtonLink href="/register" size="lg">
                  Become a member
                </ButtonLink>
                <ButtonLink href="/login" variant="secondary" size="lg">
                  Sign in
                </ButtonLink>
              </div>
            </div>
          </div>
        </Lamp>

        <div aria-hidden="true" className="overflow-hidden border-y border-rule py-4">
          <div className="flex w-max animate-ticker">
            {[0, 1].map((k) => (
              <ul key={k} className="flex">
                {TICKER.map(([title, year]) => (
                  <li key={title} className="flex items-baseline gap-3 px-8 whitespace-nowrap">
                    <span className="font-display text-2xl italic text-ink">{title}</span>
                    <span className="text-sm text-muted tnum">{year}</span>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>

        <section className="light bg-paper py-28 sm:py-44">
          <div className={gutter}>
            <Statement />
          </div>
        </section>

        <Chapters />

        <section className="light bg-paper py-24 sm:py-40">
          <div className={gutter}>
            <h2 className="reveal max-w-[16ch] font-display text-5xl leading-none text-ink sm:text-7xl">The rules fit on a bookmark.</h2>
            <dl className="mt-16 grid border-t border-rule-strong sm:mt-24 sm:grid-cols-3">
              {FIGURES.map((f) => (
                <div
                  key={f.unit}
                  className="flex flex-col-reverse justify-end gap-5 border-b border-rule-strong py-8 sm:border-b-0 sm:px-8 sm:py-10 sm:first:pl-0 sm:[&+&]:border-l"
                >
                  <dt className="max-w-[24ch] text-lg text-muted">{f.label}</dt>
                  <dd className="flex items-baseline gap-3 text-ink">
                    <RollingNumber value={f.value} className="font-display text-[6.5rem] lg:text-[9rem]" />
                    <span className="font-display text-2xl italic lg:text-3xl">{f.unit}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="membership" className="scroll-mt-8 py-24 sm:py-40">
          <div className={gutter}>
            <h2 className="reveal mb-14 font-display text-6xl leading-[0.9] text-ink sm:mb-20 sm:text-9xl">Membership</h2>
            <LandingPlans />
          </div>
        </section>

        <Lamp className="border-t border-rule" rest={[0.3, 0.5]}>
          <SpineWall rows={3} />
          <div className={`${gutter} relative z-10 flex flex-col justify-between gap-24 pb-8 pt-28 sm:pt-44`}>
            <Link
              href="/register"
              className="w-fit font-display text-[clamp(4.5rem,17vw,17rem)] leading-[0.85] tracking-[-0.035em] text-ink transition-colors duration-500 [text-shadow:0_4px_60px_rgba(0,0,0,.7)] hover:text-accent"
            >
              Come <em>in.</em>
            </Link>
            <footer className="flex flex-col gap-2 border-t border-rule-strong pt-6 text-sm text-ink-soft sm:flex-row sm:items-center sm:justify-between">
              <p>Donrifa library</p>
              <Link href="/admin/login" className="draw-link inline-flex w-fit items-center pointer-coarse:min-h-11">
                Staff sign-in
              </Link>
            </footer>
          </div>
        </Lamp>
      </main>
    </div>
  );
}
