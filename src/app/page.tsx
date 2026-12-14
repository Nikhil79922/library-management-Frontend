import Link from "next/link";
import { Logo } from "@/components/brand";
import { Chapters } from "@/components/landing/chapters";
import { CoverShelf } from "@/components/landing/cover-shelf";
import { HeroCard } from "@/components/landing/hero-card";
import { Intro } from "@/components/landing/intro";
import { LandingPlans } from "@/components/landing/plans";
import { SpineWall } from "@/components/landing/spine-wall";
import { Statement } from "@/components/landing/statement";
import { Lamp } from "@/components/motion/lamp";
import { ButtonLink } from "@/components/ui/button";
import { Lines } from "@/components/ui/misc";

const gutter = "mx-auto w-full max-w-[88rem] px-5 sm:px-8 lg:px-12 2xl:max-w-[96rem]";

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
              className="hidden h-9 items-center rounded-md px-3 text-sm font-medium text-ink-soft transition-colors hover:bg-sunk hover:text-ink pointer-coarse:h-11 sm:inline-flex"
            >
              Plans
            </a>
            <ButtonLink href="/login" variant="ghost">
              Sign in
            </ButtonLink>
          </nav>
        </div>
      </header>

      <main>
        <Lamp className="hero flex min-h-[max(100svh,40rem)] flex-col justify-end short:min-h-svh">
          <SpineWall rows={5} />
          {/* Shade behind the words; on phones it covers most of the wall. */}
          <div aria-hidden="true" className="absolute inset-x-0 bottom-0 z-[1] h-[88%] bg-linear-to-t from-paper via-paper/85 via-55% to-transparent sm:h-3/4 sm:via-paper/60" />
          <div
            className={`${gutter} relative z-10 grid items-end gap-7 pb-12 pt-20 sm:gap-10 sm:pb-20 sm:pt-28 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-12 xl:gap-16 short:pb-6 short:pt-20`}
          >
            <HeroCard className="short:hidden lg:order-2 lg:mb-2" />
            <div className="lg:order-1">
              <h1 className="font-heading text-[clamp(2.25rem,10vw,3.5rem)] font-medium leading-[1.04] tracking-[-0.025em] text-ink sm:text-[clamp(2.75rem,min(8.6vw,11.5svh),5.75rem)] lg:text-[clamp(3.5rem,min(5.9vw,12svh),6rem)] short:text-4xl">
                <Lines lines={["Every shelf,", "one membership."]} start={1} />
              </h1>
              <p className="mt-6 max-w-[42ch] text-[1.0625rem] leading-7 text-ink-soft sm:text-xl sm:leading-8 short:mt-3 short:text-base">
                Pay once for a plan, then borrow from the whole catalogue and take the books home.
              </p>
              <div className="mt-8 flex flex-wrap gap-3 short:mt-4">
                <ButtonLink href="/register" size="lg" className="sm:h-12 sm:px-7 sm:text-base">
                  Become a member
                </ButtonLink>
                <ButtonLink href="/login" variant="secondary" size="lg" className="sm:h-12 sm:px-7 sm:text-base">
                  Sign in
                </ButtonLink>
              </div>
            </div>
          </div>
        </Lamp>

        {/* The light band: what Folio is, in reading type, over a shelf of books face out. */}
        <section aria-label="About Folio" className="bg-surface pt-24 sm:pt-32 lg:pt-40">
          <div className={gutter}>
            <Statement />
          </div>
          <CoverShelf className="mt-16 sm:mt-24 lg:mt-28" />
        </section>

        <Chapters />

        <section id="membership" aria-labelledby="plans-title" className="scroll-mt-8 bg-paper py-20 sm:py-28 lg:py-32">
          <div className={gutter}>
            <div className="mb-10 sm:mb-12">
              <h2 id="plans-title" className="font-heading text-4xl font-medium tracking-[-0.02em] text-ink sm:text-5xl">
                Choose a plan
              </h2>
              <p className="mt-3 max-w-[48ch] text-base leading-7 text-muted sm:text-lg">
                Pay once for a set number of days. Nothing renews by itself.
              </p>
            </div>
            <LandingPlans />
          </div>
        </section>

        <Lamp className="border-t border-rule" rest={[0.3, 0.5]}>
          <SpineWall rows={3} />
          <div aria-hidden="true" className="absolute inset-0 z-[1] bg-linear-to-b from-paper/55 to-paper/95" />
          <div className={`${gutter} relative z-10 flex flex-col justify-between gap-20 pb-8 pt-24 sm:gap-28 sm:pt-32`}>
            <div>
              <h2 className="font-heading text-6xl font-medium leading-none tracking-[-0.03em] text-ink sm:text-8xl">Come in.</h2>
              <p className="mt-6 max-w-[44ch] text-base leading-7 text-ink-soft sm:text-lg sm:leading-8">
                Create your account now, and choose a plan when you’re ready to borrow.
              </p>
              <ButtonLink href="/register" size="lg" className="mt-8">
                Become a member
              </ButtonLink>
            </div>
            <footer className="flex flex-col gap-2 border-t border-rule pt-6 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
              <p>Folio library</p>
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
