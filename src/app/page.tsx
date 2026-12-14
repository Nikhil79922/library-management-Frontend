import Link from "next/link";
import { ArrowRight } from "lucide-react";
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

const gutter = "mx-auto w-full max-w-7xl px-5 sm:px-8";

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
    <div className="overflow-x-clip bg-paper text-ink">
      <noscript>
        <style>{".intro{display:none!important}"}</style>
      </noscript>
      <Intro />

      {/* Over the dark hero, so it always uses the dark theme. */}
      <header className="dark absolute inset-x-0 top-0 z-20">
        <div className={`${gutter} flex h-16 items-center justify-between gap-4 sm:h-20`}>
          <Logo />
          <nav aria-label="Main" className="flex items-center gap-1.5 sm:gap-2">
            <a
              href="#membership"
              className="hidden h-9 items-center rounded-md px-3 text-sm font-medium pointer-coarse:h-11 text-ink-soft transition-colors hover:bg-sunk hover:text-ink sm:inline-flex"
            >
              Membership
            </a>
            <ButtonLink href="/login" variant="ghost">
              Sign in
            </ButtonLink>
            <ButtonLink href="/register" className="hidden sm:inline-flex">
              Join
            </ButtonLink>
          </nav>
        </div>
      </header>

      <main>
        <div className="dark bg-paper">
          <Lamp className="hero flex min-h-[max(100svh,36rem)] flex-col justify-end short:min-h-[26rem]">
            <SpineWall rows={5} />
            {/* Shade behind the words; on phones they cover most of the wall. */}
            <div aria-hidden="true" className="absolute inset-x-0 bottom-0 z-[1] h-[88%] bg-linear-to-t from-paper via-paper/85 via-55% to-transparent sm:h-3/4 sm:via-paper/60" />
            <div className={`${gutter} relative z-10 pb-12 pt-32 sm:pb-20 short:pb-6 short:pt-20`}>
              <p className="inline-flex items-center gap-2 rounded-full border border-rule-strong bg-surface/70 px-3 py-1 text-[0.8125rem] font-medium text-ink-soft backdrop-blur-sm">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
                The library, by membership
              </p>
              <h1 className="mt-5 max-w-[15ch] text-[clamp(2.625rem,min(6.4vw,12svh),5.25rem)] font-semibold leading-[1.02] tracking-[-0.04em] text-ink short:mt-3">
                <Lines lines={["Every shelf,", <span key="b" className="text-accent">one membership.</span>]} start={2} />
              </h1>
              <p className="mt-5 max-w-[50ch] text-base leading-7 text-ink-soft sm:text-lg sm:leading-8 short:mt-3">
                Join a plan, borrow from the whole catalogue, and keep your loans, renewals and fines in one place.
              </p>
              <div className="mt-8 flex flex-wrap gap-3 short:mt-4">
                <ButtonLink href="/register" size="lg">
                  Become a member
                  <ArrowRight aria-hidden="true" />
                </ButtonLink>
                <ButtonLink href="/login" variant="secondary" size="lg">
                  Sign in
                </ButtonLink>
              </div>
            </div>
          </Lamp>

          <div aria-hidden="true" className="overflow-hidden border-y border-rule py-3.5">
            <div className="flex w-max animate-ticker">
              {[0, 1].map((k) => (
                <ul key={k} className="flex">
                  {TICKER.map(([title, year]) => (
                    <li key={title} className="flex items-baseline gap-2 whitespace-nowrap px-6">
                      <span className="text-sm font-medium text-ink-soft">{title}</span>
                      <span className="text-[0.8125rem] text-muted tnum">{year}</span>
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          </div>
        </div>

        <section className="bg-surface py-20 sm:py-28 lg:py-36">
          <div className={`${gutter} grid gap-6 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] lg:gap-16`}>
            <p className="text-sm font-semibold text-accent lg:pt-3">About Donrifa</p>
            <Statement />
          </div>
        </section>

        <Chapters />

        <section className="py-20 sm:py-28">
          <div className={gutter}>
            <div className="max-w-2xl">
              <h2 className="reveal text-3xl font-semibold tracking-tight text-ink sm:text-4xl">The rules fit on a bookmark.</h2>
              <p className="reveal mt-3 text-base leading-7 text-muted sm:text-lg">The same three limits apply to every loan, on every plan.</p>
            </div>
            <dl className="mt-10 grid gap-4 sm:mt-12 sm:grid-cols-3">
              {FIGURES.map((f) => (
                <div key={f.unit} className="reveal flex flex-col-reverse justify-end gap-3 rounded-lg border border-rule bg-surface p-6 shadow-card sm:p-7">
                  <dt className="text-sm leading-6 text-muted">{f.label}</dt>
                  <dd className="flex items-baseline gap-2 text-ink">
                    <RollingNumber value={f.value} className="text-5xl font-semibold tracking-tight lg:text-6xl" />
                    <span className="text-base font-medium text-muted">{f.unit}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="membership" className="scroll-mt-8 border-t border-rule bg-surface py-20 sm:py-28">
          <div className={gutter}>
            <div className="mb-10 max-w-2xl sm:mb-12">
              <h2 className="reveal text-3xl font-semibold tracking-tight text-ink sm:text-4xl">Membership</h2>
              <p className="reveal mt-3 text-base leading-7 text-muted sm:text-lg">Pay once for a set number of days. Nothing renews by itself.</p>
            </div>
            <LandingPlans />
          </div>
        </section>

        <Lamp className="border-t border-rule" rest={[0.3, 0.5]}>
          <SpineWall rows={3} />
          <div aria-hidden="true" className="absolute inset-0 z-[1] bg-linear-to-b from-paper/55 to-paper/95" />
          <div className={`${gutter} relative z-10 flex flex-col justify-between gap-20 pb-8 pt-24 sm:gap-28 sm:pt-32`}>
            <div>
              <Link
                href="/register"
                className="group inline-flex items-center gap-3 text-5xl font-semibold leading-none tracking-[-0.04em] text-ink transition-colors duration-300 hover:text-accent sm:gap-5 sm:text-7xl"
              >
                Come in.
                <ArrowRight aria-hidden="true" className="size-10 transition-transform duration-300 ease-settle group-hover:translate-x-2 sm:size-14" strokeWidth={2.25} />
              </Link>
              <p className="mt-5 max-w-[46ch] text-base leading-7 text-ink-soft sm:text-lg">Create an account in a minute, and choose a plan when you’re ready to borrow.</p>
            </div>
            <footer className="flex flex-col gap-2 border-t border-rule pt-6 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
              <p>Donrifa library</p>
              <Link href="/admin/login" className="inline-flex w-fit items-center font-medium text-ink-soft transition-colors hover:text-ink pointer-coarse:min-h-11">
                Staff sign-in
              </Link>
            </footer>
          </div>
        </Lamp>
      </main>
    </div>
  );
}
