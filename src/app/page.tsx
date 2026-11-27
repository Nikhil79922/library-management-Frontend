import Link from "next/link";
import { BookOpenText, FolderTree, KeyRound, Layers } from "lucide-react";
import { Logo, ThemeToggle } from "@/components/brand";
import { ButtonLink } from "@/components/ui/button";
import { Shelf } from "@/components/landing/shelf";

const FEATURES = [
  {
    icon: BookOpenText,
    title: "Find any book in seconds",
    body: "Search by title, author, ISBN or publisher, then narrow by genre, language, price, page count or publication date.",
  },
  {
    icon: Layers,
    title: "Know what's on the shelf",
    body: "Every title shows its total and available copies, so staff and members see availability at a glance.",
  },
  {
    icon: FolderTree,
    title: "Genres that nest",
    body: "Organise the catalogue into genres and sub-genres, ordered the way your library arranges its rooms.",
  },
  {
    icon: KeyRound,
    title: "Sign in your way",
    body: "Use a password, a one-time code by email or phone, or your Google account. Staff have a separate sign-in.",
  },
];

export default function LandingPage() {
  return (
    // overflow-x-clip (not hidden) keeps the shelf's right bleed from causing page scroll without making a scroll container.
    <div className="min-h-dvh overflow-x-clip">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-5 sm:px-8">
        <Logo />
        <nav className="flex items-center gap-1 sm:gap-2">
          <ThemeToggle />
          <ButtonLink href="/login" variant="ghost" size="sm">
            Sign in
          </ButtonLink>
          {/* On phones the hero's own call to action sits just below; the header keeps to sign-in. */}
          <ButtonLink href="/register" size="sm" className="hidden sm:inline-flex">
            Create account
          </ButtonLink>
        </nav>
      </header>

      <main>
        {/* minmax(0, …) tracks: without them the shelf's intrinsic width widens the single mobile column and clips the copy. */}
        <section className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] items-end gap-12 px-5 pb-16 pt-8 sm:px-8 sm:pb-20 md:pt-16 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-8 lg:pb-28 sm:[@media(max-height:32rem)]:pt-8">
          <div className="min-w-0 max-w-xl">
            <h1 className="font-display text-[2.5rem] leading-[1.04] text-balance text-ink min-[400px]:text-[2.75rem] sm:text-6xl sm:leading-[1.02] lg:text-[3.5rem] xl:text-[4.25rem] sm:[@media(max-height:32rem)]:text-5xl">
              Your library&rsquo;s catalogue, kept in order.
            </h1>
            <p className="mt-5 max-w-[46ch] text-[1.0625rem] leading-relaxed text-ink-soft sm:mt-6 sm:text-lg">
              Folio is where your library keeps its books and genres. Members can see what&rsquo;s available, and staff
              can keep the catalogue accurate.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3 sm:mt-9">
              <ButtonLink href="/register" size="lg">
                Create your account
              </ButtonLink>
              <ButtonLink href="/login" variant="secondary" size="lg">
                Sign in
              </ButtonLink>
            </div>
          </div>
          {/* Bleeds off the right edge: below lg it runs to the viewport edge and the shelf clips its own spines;
              from lg it keeps its natural width, overhanging the column into the page margin (clipped by the root). */}
          <div className="relative -mr-5 min-w-0 sm:-mr-8 lg:mr-0 lg:w-max">
            <Shelf />
          </div>
        </section>

        <section className="border-t border-rule bg-surface/60">
          <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-10 px-5 py-14 sm:px-8 sm:py-16 md:grid-cols-2 lg:py-20">
            {FEATURES.map((f) => (
              <div key={f.title} className="flex gap-4">
                <f.icon className="mt-1 size-5 shrink-0 text-green" strokeWidth={1.75} aria-hidden="true" />
                <div className="min-w-0">
                  <h2 className="font-display text-xl text-ink">{f.title}</h2>
                  <p className="mt-1.5 max-w-[52ch] leading-relaxed text-muted">{f.body}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-col items-start gap-1 px-5 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-8">
        <p>Folio library catalogue</p>
        <Link
          href="/admin/login"
          className="inline-flex items-center underline-offset-4 hover:text-ink hover:underline pointer-coarse:min-h-11"
        >
          Staff sign-in
        </Link>
      </footer>
    </div>
  );
}
