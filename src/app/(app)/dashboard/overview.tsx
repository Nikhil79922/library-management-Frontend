"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import {
  AlarmClock,
  ArrowRight,
  BookCheck,
  BookOpen,
  BookPlus,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  FileUp,
  FolderPlus,
  HandCoins,
  Library,
  RotateCcw,
  Tags,
  Users,
} from "lucide-react";
import { booksApi, finesApi, genresApi, loansApi, paymentsApi, usersApi } from "@/lib/api/endpoints";
import { ApiError, errorMessage } from "@/lib/api/client";
import type { BookLoan, BookResponse, Fine, GenreResponse, PageResponse, Payment } from "@/lib/api/types";
import { bindingFor, hashString } from "@/lib/cover";
import { queryKeys, useBooksById, useMyFineSummary, useMyOpenLoans, useMySubscription } from "@/lib/hooks";
import { useSession } from "@/lib/auth/use-session";
import { cn, daysUntil, dueLabel, formatDate, formatMoney, formatNumber, greeting, plural } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { EmptyState, PageHeader, Panel, PanelHeader, StatCard } from "@/components/ui/misc";
import { Table, TwoLine, type Column } from "@/components/ui/data-table";
import { BookCard } from "@/components/book/book-bits";
import { FINE_TYPE, PAYMENT_TYPE, PaymentBadge, loanStatus } from "@/components/library/status";
import { LoanCover, RenewButton, canRenew, dueTone } from "@/components/member/loans";
import { LibraryCard } from "@/components/member/library-card";
import { SpineWall } from "@/components/landing/spine-wall";
import { ReadingRoomBand } from "@/components/member/reading-room-band";
import { CoverSource } from "@/components/motion/cover-morph";
import { PendingNotice } from "@/components/member/payment";
import { Section, TextLink } from "@/components/member/section";
import { MemberLink, useMembersById } from "@/components/desk/members";

export function Overview() {
  const { canManage } = useSession();
  return canManage ? <DeskOverview /> : <MemberOverview />;
}

/* ---------------- Shared data ---------------- */

const RECENT = { page: 0, size: 10, sort: "createdAt,desc", active: true };

function useRecentBooks() {
  return useQuery({ queryKey: queryKeys.bookSearch(RECENT), queryFn: () => booksApi.search(RECENT) });
}

function useTopGenres() {
  return useQuery({ queryKey: queryKeys.topGenres, queryFn: () => genresApi.topOrder({ page: 0, size: 8 }) });
}

/* ---------------- Members ---------------- */

function MemberOverview() {
  const loans = useMyOpenLoans();
  return (
    <>
      <MemberOpening loans={loans} />
      <PendingNotice kind="membership" className="mt-8" />
      <PendingNotice kind="fine" className="mt-8" />
      <div className="mt-14 space-y-16 sm:mt-16 sm:space-y-20">
        {loans.data && loans.data.length > 0 && <OnLoanNow loans={loans.data} />}
        <NewOnTheShelves />
        <div className="grid gap-x-14 gap-y-16 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] xl:gap-x-20">
          <GenrePile />
          <Section id="isbn-heading" title="Look up an ISBN" className="lg:self-start">
            <p className="max-w-[46ch] text-sm leading-6 text-muted">The number by the barcode on the back cover, or on the copyright page.</p>
            <IsbnForm className="mt-4 max-w-md" />
          </Section>
        </div>
      </div>
    </>
  );
}

/** "22 Dec": a due date is never more than weeks away, so the day and month say it all. */
const slipDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const dayMonth = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : slipDay.format(d);
};

/** What sits under a due date: "In 8 days", "Tomorrow", "3 days late". */
function fromToday(iso: string) {
  const days = daysUntil(iso);
  if (new Date(iso) < new Date()) return days === 0 ? "Due earlier today" : `${plural(-days, "day")} late`;
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${plural(days, "day")}`;
}

function loansSentence(loans: BookLoan[]) {
  if (loans.length === 0) return "You have nothing on loan.";
  const late = loans.filter((l) => loanStatus(l) === "OVERDUE").length;
  const have = `You have ${plural(loans.length, "book")} on loan`;
  if (late === loans.length) return `${have}, ${late === 1 ? "and it’s late" : "all late"}.`;
  if (late > 0) return `${have}, ${late} of them late.`;
  return `${have}. ${loans.length === 1 ? "It’s" : "The first is"} due back on ${dayMonth(loans[0].dueDate)}.`;
}

/**
 * The reading room: a dark green band under the header holding the greeting and the member's card, with the two
 * slips that matter most (what's due, what's owed) standing across its lower edge.
 *
 * The band spans the window without widening the page: its colour is a border image drawn outside its box, and
 * that never scrolls. A faint wall of spines sits in the middle of it, and a brass hairline runs along its foot.
 */
function MemberOpening({ loans }: { loans: ReturnType<typeof useMyOpenLoans> }) {
  const { user } = useSession();
  const firstName = user?.fullName.split(" ")[0] ?? "";
  const subscription = useMySubscription();
  const fines = useMyFineSummary();
  const owes = (fines.data?.pendingCount ?? 0) > 0;

  return (
    <section aria-labelledby="greeting" className="relative isolate">
      <ReadingRoomBand className="bottom-16 sm:bottom-20">
        <div className="absolute inset-y-0 -inset-x-4 overflow-hidden opacity-[0.17] [mask-image:linear-gradient(90deg,transparent,#000_16%,#000_84%,transparent)] sm:-inset-x-6 lg:-inset-x-8 [&_.shelf]:animate-none">
          <SpineWall rows={3} />
        </div>
      </ReadingRoomBand>

      <div className="grid gap-x-10 gap-y-7 pt-7 sm:gap-y-9 sm:pt-11 md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,23rem)] lg:gap-x-14 lg:pt-14 xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] xl:gap-x-20 xl:pt-16">
        <header className="dark min-w-0 animate-rise [animation-duration:600ms] md:col-start-1 md:row-start-1 md:self-center lg:self-start">
          <h1
            id="greeting"
            className="font-heading text-[2.125rem] font-medium leading-[1.06] tracking-[-0.025em] text-ink wrap-break-word sm:text-5xl md:text-[2.625rem] lg:text-[3.5rem] xl:text-[4rem]"
          >
            {greeting()}, {firstName}
          </h1>
          {/* A space holds the line so the page doesn't jump when the answer comes. */}
          <p className="mt-3 min-h-7 max-w-[48ch] text-base leading-7 text-ink-soft sm:mt-4 sm:text-lg">
            {loans.data ? loansSentence(loans.data) : loans.isError ? "Here’s your library." : " "}
          </p>
        </header>

        <CardOnTheDesk name={user?.fullName ?? ""} memberId={user?.id} subscription={subscription} owes={owes} />

        <div className="grid grid-cols-2 gap-3 sm:gap-5 md:col-span-2 lg:col-span-1 lg:col-start-1 lg:row-start-2 lg:self-end">
          <DueNext loans={loans} />
          <Owed fines={fines} />
        </div>
      </div>
    </section>
  );
}

/** The library card, set down on the band, and under it the one thing to know about the plan. */
function CardOnTheDesk({
  name,
  memberId,
  subscription,
  owes,
}: {
  name: string;
  memberId: number | null | undefined;
  subscription: ReturnType<typeof useMySubscription>;
  owes: boolean;
}) {
  const sub = subscription.data;
  const days = sub?.daysRemaining ?? 0;
  return (
    // From lg it shares two rows with the slips; the margin keeps it (and its light text) on the band.
    // The card keeps the page's theme, so with no plan it's pale stone lying on the dark band.
    <div className="min-w-0 md:col-start-2 md:row-start-1 lg:row-span-2 lg:mb-24 lg:self-start">
      {subscription.isPending ? (
        <div className="dark">
          <div aria-hidden="true" className="skeleton aspect-[1.586] w-full max-w-[26rem] rounded-2xl" />
          <div aria-hidden="true" className="skeleton mt-5 h-4 w-48 rounded" />
        </div>
      ) : (
        <>
          <div className="animate-rise drop-shadow-[0_22px_26px_rgb(0_0_0/0.45)] [animation-delay:90ms] [animation-duration:700ms] md:origin-bottom-left md:-rotate-2">
            <LibraryCard
              name={name}
              memberId={memberId}
              planName={sub?.planName}
              validUntil={sub?.endTime}
              state={sub?.valid ? "active" : sub ? "ended" : "none"}
            />
          </div>
          <div className="dark mt-5 animate-rise [animation-delay:160ms] [animation-duration:600ms]">
            {subscription.isError ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <p className="text-sm text-ink-soft">Your membership couldn’t load.</p>
                <Button size="xs" variant="secondary" onClick={() => void subscription.refetch()}>
                  Try again
                </Button>
              </div>
            ) : sub?.valid ? (
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-soft">
                <span>
                  <span className="font-medium text-ink tnum">{days > 0 ? plural(days, "day") : "Less than a day"}</span> left on {sub.planName}
                </span>
                <TextLink href="/membership">See membership</TextLink>
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <ButtonLink href="/membership" variant={owes ? "secondary" : "primary"}>
                  Choose a plan
                </ButtonLink>
                <p className="text-sm text-ink-soft">{sub ? `${sub.planName} has ended. Choose a plan to borrow again.` : "You need a plan to borrow books."}</p>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** A paper slip on the band's edge: a brass hairline across its head, a quiet label, then the answer large. */
function Slip({ label, delay, children }: { label: string; delay: number; children: React.ReactNode }) {
  return (
    <div
      className="relative flex min-w-0 animate-rise flex-col rounded-xl border border-rule bg-surface p-3.5 shadow-[0_1px_2px_rgb(21_32_27/0.08),0_22px_44px_-22px_rgb(10_25_19/0.55)] [animation-duration:650ms] sm:p-5 lg:p-6 dark:border-rule-strong dark:shadow-[0_1px_2px_rgb(0_0_0/0.4),0_22px_44px_-18px_rgb(0_0_0/0.85)]"
      style={{ animationDelay: `${delay}ms` }}
    >
      <span aria-hidden="true" className="absolute inset-x-3.5 top-0 h-px bg-brass/70 sm:inset-x-5 lg:inset-x-6" />
      <p className="text-[0.8125rem] font-medium text-muted">{label}</p>
      {children}
    </div>
  );
}

function SlipSkeleton() {
  return (
    <div className="rounded-xl border border-rule bg-surface p-4 shadow-card sm:p-5 lg:p-6" aria-hidden="true">
      <div className="skeleton h-4 w-24 rounded" />
      <div className="skeleton mt-4 h-11 w-28 rounded" />
      <div className="skeleton mt-3 h-4 w-20 rounded" />
      <div className="skeleton mt-8 h-4 w-3/4 rounded" />
    </div>
  );
}

const bigFigure = "font-heading text-[2.375rem] font-semibold leading-none tracking-[-0.02em] tnum sm:text-5xl lg:text-[3.25rem]";
const calmFigure = "font-heading text-lg font-semibold leading-tight tracking-[-0.01em] text-ink sm:text-2xl lg:text-[1.75rem]";

/** Like a date-due slip: the soonest date, large, and how far off it is. */
function DueNext({ loans }: { loans: ReturnType<typeof useMyOpenLoans> }) {
  const next = loans.data?.reduce<BookLoan | undefined>((a, l) => (!a || l.dueDate < a.dueDate ? l : a), undefined);
  const books = useBooksById(next ? [next.bookId] : []);
  if (loans.isPending) return <SlipSkeleton />;
  if (loans.isError) {
    return (
      <Slip label="Due back next" delay={200}>
        <p className="mt-3 text-sm text-muted">Your loans couldn’t load.</p>
        <Button size="xs" variant="secondary" className="mt-3 self-start" onClick={() => void loans.refetch()}>
          Try again
        </Button>
      </Slip>
    );
  }
  if (!next) {
    return (
      <Slip label="Due back next" delay={200}>
        <p className={cn("mt-2.5", calmFigure)}>Nothing on loan</p>
        <p className="mt-1.5 text-sm leading-6 text-muted max-sm:hidden">Find something to read in the catalogue.</p>
        <TextLink href="/books" className="mt-auto self-start pt-4">
          Browse the catalogue
        </TextLink>
      </Slip>
    );
  }
  const late = next.overdue;
  const book = books.get(next.bookId);
  return (
    <Slip label={late ? "Overdue" : "Due back next"} delay={200}>
      <p className={cn("mt-2.5", bigFigure, late ? "text-danger" : "text-ink")}>
        <span className="line-mask" style={{ "--i": 2 } as React.CSSProperties}>
          {/* Keyed by the date, so a renewal rolls the new one in. */}
          <span key={next.dueDate}>{dayMonth(next.dueDate)}</span>
        </span>
      </p>
      <p className={cn("mt-2 text-sm font-medium", late ? "text-danger" : daysUntil(next.dueDate) <= 3 ? "text-warn" : "text-ink-soft")}>{fromToday(next.dueDate)}</p>
      <div className="mt-auto pt-5">
        <Link href={`/books/${next.bookId}`} className="tap block text-[0.9375rem] font-semibold leading-snug text-ink line-clamp-2 wrap-break-word transition-colors hover:text-accent">
          {book?.title ?? `Book ${next.bookId}`}
        </Link>
        <p className={cn("mt-0.5 text-[0.8125rem]", late ? "text-danger" : "truncate text-muted")}>
          {late ? `Return it to the desk. The fine is ${formatMoney(next.estimatedFine)} so far.` : (book?.author ?? " ")}
        </p>
      </div>
    </Slip>
  );
}

/** What's owed, with the way to pay it; or plainly, nothing. */
function Owed({ fines }: { fines: ReturnType<typeof useMyFineSummary> }) {
  if (fines.isPending) return <SlipSkeleton />;
  if (fines.isError) {
    return (
      <Slip label="Fines" delay={280}>
        <p className="mt-3 text-sm text-muted">Your fines couldn’t load.</p>
        <Button size="xs" variant="secondary" className="mt-3 self-start" onClick={() => void fines.refetch()}>
          Try again
        </Button>
      </Slip>
    );
  }
  const { pendingCount, totalPending, borrowingBlocked } = fines.data;
  if (pendingCount === 0) {
    return (
      <Slip label="Fines" delay={280}>
        <p className={cn("mt-2.5 flex items-center gap-2", calmFigure)}>
          <CircleCheck className="size-[1.125rem] shrink-0 text-ok sm:size-6" aria-hidden="true" />
          Nothing to pay
        </p>
        <p className="mt-1.5 text-sm leading-6 text-muted max-sm:hidden">No fines on your account.</p>
        <TextLink href="/fines" className="mt-auto self-start pt-4">
          See fines
        </TextLink>
      </Slip>
    );
  }
  return (
    <Slip label="Fines to pay" delay={280}>
      <p className={cn("mt-2.5 text-danger", bigFigure)}>{formatMoney(totalPending)}</p>
      <p className="mt-2 text-sm leading-5 text-ink-soft">
        {plural(pendingCount, "fine")}
        {borrowingBlocked ? ". Pay before you borrow or renew." : "."}
      </p>
      <div className="mt-auto pt-5">
        <ButtonLink href="/fines" className="w-full sm:w-auto">
          Pay {formatMoney(totalPending)}
        </ButtonLink>
      </div>
    </Slip>
  );
}

const SHOWN = 6;

/** What's out: each cover large, its title, and the date it goes back, with Renew where it's allowed. */
function OnLoanNow({ loans }: { loans: BookLoan[] }) {
  const shown = loans.slice(0, SHOWN);
  const books = useBooksById(shown.map((l) => l.bookId));
  const fines = useMyFineSummary();
  const blocked = fines.data?.borrowingBlocked ?? false;

  return (
    <Section id="on-loan-heading" title="On loan now" aside={<TextLink href="/loans">{loans.length > SHOWN ? `See all ${loans.length}` : "See loans"}</TextLink>}>
      <ul className={cn("grid gap-x-12 gap-y-10 md:grid-cols-2", shown.length > 2 && "xl:grid-cols-3 xl:gap-x-10")}>
        {shown.map((loan, i) => {
          const book = books.get(loan.bookId);
          const title = book?.title ?? `Book ${loan.bookId}`;
          return (
            <li key={loan.id} className="flex min-w-0 items-start gap-5 sm:gap-7">
              <Link
                href={`/books/${loan.bookId}`}
                tabIndex={-1}
                aria-hidden="true"
                className="w-28 shrink-0 animate-cover-in sm:w-36 lg:w-40"
                style={{ animationDelay: `${i * 90}ms` }}
              >
                <CoverSource bookId={loan.bookId}>
                  <LoanCover book={book} interactive />
                </CoverSource>
              </Link>
              <div className="min-w-0 flex-1 pt-0.5">
                <h3 className="font-heading text-lg font-semibold leading-snug tracking-[-0.01em] text-ink wrap-break-word sm:text-xl">
                  <Link href={`/books/${loan.bookId}`} className="tap transition-colors hover:text-accent">
                    {title}
                  </Link>
                </h3>
                <p className="mt-0.5 text-sm text-muted wrap-break-word">{book?.author ?? " "}</p>
                <div className="mt-4 border-t border-rule pt-3 sm:mt-5">
                  <p className="text-[0.8125rem] text-muted">Due back</p>
                  <p className={cn("font-heading text-[1.75rem] font-semibold leading-tight tracking-[-0.015em] tnum", loan.overdue ? "text-danger" : "text-ink")}>
                    {dayMonth(loan.dueDate)}
                  </p>
                  <p className={cn("text-[0.8125rem] font-medium", dueTone(loan))}>{fromToday(loan.dueDate)}</p>
                </div>
                <div className="mt-4 text-[0.8125rem] leading-5">
                  {loan.overdue ? (
                    <p className="text-danger">Return it to the desk. The fine is {formatMoney(loan.estimatedFine)} so far.</p>
                  ) : canRenew(loan) && !blocked ? (
                    <RenewButton loan={loan} title={book?.title} />
                  ) : canRenew(loan) ? (
                    <p className="text-muted">Pay your fines to renew it.</p>
                  ) : (
                    <p className="text-muted">No renewals left</p>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

/** The newest books, as a row of large covers to scroll along; arrows for a mouse, a swipe on a phone. */
function NewOnTheShelves() {
  const recent = useRecentBooks();
  const strip = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  const loaded = recent.isSuccess && !recent.data.empty;

  const measure = useCallback(() => {
    const el = strip.current;
    if (!el) return;
    const start = el.scrollLeft <= 4;
    const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
    setEdges((e) => (e.start === start && e.end === end ? e : { start, end }));
  }, []);

  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    // Called once as it starts observing, so the arrows are right from the first frame.
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [loaded, measure]);

  const move = (dir: 1 | -1) => {
    const el = strip.current;
    if (!el) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: still ? "auto" : "smooth" });
  };

  const arrows = loaded && (
    <div className="hidden items-center gap-1.5 md:flex">
      <Button variant="secondary" size="icon" className="rounded-full" aria-label="Earlier books" disabled={edges.start} onClick={() => move(-1)}>
        <ChevronLeft />
      </Button>
      <Button variant="secondary" size="icon" className="rounded-full" aria-label="More books" disabled={edges.end} onClick={() => move(1)}>
        <ChevronRight />
      </Button>
    </div>
  );
  // The row runs out to the page's edges; the first and last covers keep to the column.
  const row = "-mx-4 flex gap-4 px-4 sm:-mx-6 sm:gap-6 sm:px-6 lg:-mx-8 lg:px-8";
  const item = "w-[42vw] max-w-52 shrink-0 snap-start sm:w-48 sm:max-w-none lg:w-52 xl:w-56";

  return (
    <Section
      id="new-heading"
      title="New on the shelves"
      aside={
        <div className="flex items-center gap-5">
          {arrows}
          <TextLink href="/books?sort=createdAt,desc">See all</TextLink>
        </div>
      }
    >
      {recent.isPending ? (
        <div className={cn(row, "overflow-hidden pb-4 pt-1")} aria-hidden="true">
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className={item}>
              <div className="skeleton aspect-[2/3] w-full rounded-[2px_4px_4px_2px]" />
              <div className="skeleton mt-3 h-3.5 w-4/5 rounded" />
              <div className="skeleton mt-2 h-3 w-1/2 rounded" />
            </div>
          ))}
        </div>
      ) : recent.isError ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="text-sm text-danger">{errorMessage(recent.error)}</p>
          <Button size="xs" variant="secondary" onClick={() => void recent.refetch()}>
            Try again
          </Button>
        </div>
      ) : recent.data.empty ? (
        <EmptyState title="The shelves are empty" description="No books have been added yet." />
      ) : (
        <div
          ref={strip}
          onScroll={measure}
          role="group"
          aria-label="Newest books"
          className={cn(row, "scroll-strip snap-x snap-mandatory scroll-px-4 overflow-x-auto pb-4 pt-1 sm:scroll-px-6 lg:scroll-px-8")}
        >
          {recent.data.content.map((b, i) => (
            <div key={b.id} className={item}>
              <BookCard book={b} index={i} />
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

/** One genre as a book lying in a pile: its own cloth, foil rules at both ends, its name along the spine. */
function GenreVolume({ genre, index }: { genre: GenreResponse; index: number }) {
  const seed = `genre:${genre.code || genre.name}`;
  const b = bindingFor(seed);
  const h = hashString(seed);
  // A loose pile: each volume a little shorter or longer, nudged one way or the other.
  const inset = 6 + (h % 7) * 5;
  const right = (h >> 3) % 2 === 0;
  const count = genre.subGenres.length;
  return (
    <li className="animate-rise [animation-duration:550ms]" style={{ animationDelay: `${index * 55}ms`, marginLeft: right ? 0 : inset, marginRight: right ? inset : 0 }}>
      <Link
        href={`/books?genreId=${genre.id}`}
        className="group relative flex min-h-12 items-center justify-between gap-4 overflow-hidden rounded-[3px] px-5 py-2.5 shadow-[inset_0_1px_0_rgb(255_255_255/0.14),inset_0_-2px_0_rgb(0_0_0/0.18),0_1px_2px_rgb(0_0_0/0.18)] transition-transform duration-300 ease-settle hover:translate-x-[3px] focus-visible:translate-x-[3px] focus-visible:outline-offset-2"
        style={{
          backgroundColor: b.cloth,
          color: b.ink,
          backgroundImage: "repeating-linear-gradient(45deg, rgb(255 255 255 / 0.035) 0 1px, transparent 1px 3px), repeating-linear-gradient(-45deg, rgb(0 0 0 / 0.05) 0 1px, transparent 1px 3px)",
        }}
      >
        <span aria-hidden="true" className="absolute inset-y-2 left-2 w-px opacity-80" style={{ background: b.foil }} />
        <span aria-hidden="true" className="absolute inset-y-2 right-2 w-px opacity-80" style={{ background: b.foil }} />
        <span className="min-w-0 truncate font-heading text-[1.0625rem] font-semibold tracking-[-0.005em]">{genre.name}</span>
        {count > 0 && <span className="shrink-0 text-xs font-medium opacity-80 tnum">{plural(count, "sub-genre")}</span>}
      </Link>
    </li>
  );
}

/** Genres as books in a pile (two piles from sm), resting on a ledge. */
const LEDGE =
  "mt-0.5 h-2.5 rounded-[2px] bg-[color-mix(in_oklab,var(--ink)_13%,var(--surface))] shadow-[inset_0_1px_0_rgb(255_255_255/0.4),0_12px_16px_-10px_rgb(21_32_27/0.5)] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_12px_16px_-10px_rgb(0_0_0/0.9)]";

function GenrePile() {
  const top = useTopGenres();
  const genres = top.data?.content ?? [];
  const half = Math.ceil(genres.length / 2);
  const piles = [genres.slice(0, half), genres.slice(half)].filter((p) => p.length > 0);

  return (
    <Section id="genres-heading" title="Browse by genre" aside={<TextLink href="/genres">All genres</TextLink>}>
      {top.isPending ? (
        <div className="grid gap-x-10 gap-y-8 sm:grid-cols-2" aria-hidden="true">
          {[0, 1].map((p) => (
            <div key={p} className="space-y-1">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="skeleton h-12 rounded-[3px]" />
              ))}
            </div>
          ))}
        </div>
      ) : top.isError ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="text-sm text-danger">{errorMessage(top.error)}</p>
          <Button size="xs" variant="secondary" onClick={() => void top.refetch()}>
            Try again
          </Button>
        </div>
      ) : genres.length === 0 ? (
        <p className="text-sm text-muted">No genres yet.</p>
      ) : (
        <div className="grid items-end gap-x-10 gap-y-8 sm:grid-cols-2">
          {piles.map((pile, p) => (
            <div key={p}>
              <ul className="flex flex-col gap-1">
                {pile.map((g, i) => (
                  <GenreVolume key={g.id} genre={g} index={p * half + i} />
                ))}
              </ul>
              <div aria-hidden="true" className={LEDGE} />
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

function IsbnForm({ className }: { className?: string }) {
  const router = useRouter();
  const [isbn, setIsbn] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const lookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = isbn.replace(/[\s-]/g, "").toUpperCase();
    if (!/^(?:[0-9]{9}[0-9X]|[0-9]{13})$/.test(clean)) return setError("Enter a 10- or 13-digit ISBN.");
    setError(null);
    setBusy(true);
    try {
      const book = await booksApi.byIsbn(clean);
      router.push(`/books/${book.id}`);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 404 ? `No book has ISBN ${clean}.` : errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={className}>
      <form onSubmit={lookup} className="flex items-start gap-2" noValidate>
        <label htmlFor="isbn-lookup" className="sr-only">
          ISBN
        </label>
        <Input
          id="isbn-lookup"
          value={isbn}
          onChange={(e) => setIsbn(e.target.value)}
          placeholder="978…"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 font-mono tnum"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "isbn-error" : undefined}
        />
        <Button type="submit" variant="secondary" loading={busy} className="shrink-0">
          Find
        </Button>
      </form>
      {error && (
        <p id="isbn-error" role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/* ---------------- Staff ---------------- */

function DeskOverview() {
  return (
    <>
      <PageHeader
        title="Overview"
        description="The desk and the shelves, as they stand now."
        actions={
          <>
            <ButtonLink href="/books/new">
              <BookPlus /> Add a book
            </ButtonLink>
            <ButtonLink href="/books/import" variant="secondary">
              <FileUp /> Import
            </ButtonLink>
            <ButtonLink href="/genres?new=1" variant="secondary">
              <FolderPlus /> New genre
            </ButtonLink>
          </>
        }
      />
      <DeskFigures />
      {/* Two panels side by side once each has room for its table (1440px and up). */}
      <div className="mt-6 grid gap-6 min-[90rem]:grid-cols-2">
        <OverdueLoans />
        <FinesToCollect />
        <RecentPayments />
        <DeskRecentlyAdded />
        <DeskGenres />
        <Panel className="min-[90rem]:self-start">
          <PanelHeader id="isbn-heading" title="Look up an ISBN" description="The number by the barcode on the back cover, or on the copyright page." />
          <IsbnForm className="px-4 py-4 sm:px-5" />
        </Panel>
      </div>
    </>
  );
}

/** A listing's size, from the smallest page of it. */
const countOf = (load: (q: { page: number; size: number }) => Promise<PageResponse<unknown>>) => load({ page: 0, size: 1 }).then((p) => p.totalElements);

/** The figure as the card shows it: undefined while it loads, null if it couldn't be counted. */
const figure = (q: { data: number | undefined; isError: boolean }) => (q.data !== undefined ? formatNumber(q.data) : q.isError ? null : undefined);

function DeskFigures() {
  const catalogue = useQuery({
    queryKey: queryKeys.stats,
    queryFn: async () => {
      const [titles, copies, genres] = await Promise.all([booksApi.countActive(), booksApi.countAvailable(), genresApi.countActive()]);
      return { titles, copies, genres };
    },
  });
  const overdue = useQuery({ queryKey: [...queryKeys.loans, "count", "overdue"], queryFn: () => countOf(loansApi.overdue) });
  const onTime = useQuery({
    queryKey: [...queryKeys.loans, "count", "checked-out"],
    queryFn: () => countOf((q) => loansApi.search({ status: "CHECKED_OUT" }, q)),
  });
  // The API counts a late book as overdue only, but it's still out.
  const onLoan = {
    data: onTime.data === undefined || overdue.data === undefined ? undefined : onTime.data + overdue.data,
    isError: onTime.isError || overdue.isError,
  };
  const fines = useQuery({ queryKey: [...queryKeys.fines, "count", "pending"], queryFn: () => countOf((q) => finesApi.all("PENDING", q)) });
  const failedRefunds = useQuery({
    queryKey: [...queryKeys.payments, "count", "failed-refunds"],
    queryFn: () => countOf((q) => paymentsApi.refunds("FAILED", q)),
  });
  const members = useQuery({ queryKey: [...queryKeys.users, "count"], queryFn: () => countOf(usersApi.list) });
  const { data, isError } = catalogue;
  const some = (n: number | undefined) => (n ?? 0) > 0;

  return (
    <section aria-label="Figures" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <StatCard label="On loan" value={figure(onLoan)} hint="Out now, late ones included" icon={BookOpen} href="/desk/loans" />
      <StatCard
        label="Overdue"
        value={figure(overdue)}
        hint="Past their due date"
        icon={AlarmClock}
        tone={some(overdue.data) ? "danger" : "neutral"}
        href="/desk/loans?status=OVERDUE"
      />
      <StatCard
        label="Fines to collect"
        value={figure(fines)}
        hint="Not yet paid"
        icon={HandCoins}
        tone={some(fines.data) ? "warn" : "neutral"}
        href="/desk/fines?status=PENDING"
      />
      <StatCard
        label="Failed refunds"
        value={figure(failedRefunds)}
        hint="Turned down by the gateway"
        icon={RotateCcw}
        tone={some(failedRefunds.data) ? "danger" : "neutral"}
        href="/desk/payments?show=failed"
      />
      <StatCard label="Members" value={figure(members)} hint="Accounts in the library" icon={Users} href="/desk/members" />
      <StatCard label="Titles" value={figure({ data: data?.titles, isError })} hint="In the catalogue" icon={Library} href="/books" />
      <StatCard
        label="Copies on the shelf"
        value={figure({ data: data?.copies, isError })}
        hint="Ready to borrow"
        icon={BookCheck}
        href="/books?sort=availableCopies,desc"
      />
      <StatCard label="Genres" value={figure({ data: data?.genres, isError })} hint="In use" icon={Tags} href="/genres" />
    </section>
  );
}

/** The link at the right of a panel's title row. */
function PanelLink({ href, label, children }: { href: string; label?: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="group -my-1 inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[0.8125rem] font-medium text-accent transition-colors hover:bg-accent-soft pointer-coarse:min-h-11"
    >
      {children}
      <ArrowRight className="size-3.5" aria-hidden="true" />
    </Link>
  );
}

/** A row as phones show it: what it is, a quieter line under it, and the figure on the right. */
interface Summary {
  primary: React.ReactNode;
  secondary: React.ReactNode;
  value: React.ReactNode;
}

/**
 * The first few rows of a list, in a panel: loading, error and empty states included. From sm up it's a
 * table; on a phone each row folds into two lines, so a panel never has to be scrolled sideways.
 */
function PanelTable<T extends { id: number }>({
  query,
  columns,
  summary,
  caption,
  empty,
  limit = 5,
  minWidth = "min-w-[28rem]",
}: {
  query: UseQueryResult<PageResponse<T>>;
  columns: Column<T>[];
  summary: (row: T) => Summary;
  caption: string;
  empty: { title: string; description?: string };
  limit?: number;
  minWidth?: string;
}) {
  if (query.isPending) {
    return (
      <div role="status" aria-label={`Loading ${caption.toLowerCase()}`}>
        <div className="h-10 border-b border-rule bg-sunk/70" />
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex items-center gap-6 border-b border-rule px-4 py-4 last:border-b-0 sm:px-5">
            <div className="skeleton h-4 w-1/3 rounded" />
            <div className="skeleton h-4 w-1/5 rounded" />
            <div className="skeleton ml-auto h-4 w-12 rounded" />
          </div>
        ))}
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-6 sm:px-5">
        <p className="text-sm text-danger">{errorMessage(query.error)}</p>
        <Button size="xs" variant="secondary" onClick={() => void query.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  if (query.data.content.length === 0) return <EmptyState className="m-3 border-0 py-8" {...empty} />;
  const rows = query.data.content.slice(0, limit);
  return (
    <>
      <ul aria-label={caption} className="divide-y divide-rule sm:hidden">
        {rows.map((row) => {
          const s = summary(row);
          return (
            <li key={row.id} className="flex items-center justify-between gap-4 px-4 py-2.5">
              <div className="min-w-0 text-sm">
                <div className="truncate font-medium text-ink">{s.primary}</div>
                <div className="truncate text-[0.8125rem] text-muted">{s.secondary}</div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1 text-sm tnum">{s.value}</div>
            </li>
          );
        })}
      </ul>
      <div className="max-sm:hidden">
        <Table rows={rows} columns={columns} caption={caption} minWidth={minWidth} />
      </div>
    </>
  );
}

const titleOf = (id: number, book: Pick<BookResponse, "title"> | undefined) => book?.title ?? `Book ${id}`;

function BookLink({ id, book }: { id: number; book: Pick<BookResponse, "title"> | undefined }) {
  return (
    <Link href={`/books/${id}`} className="tap hover:text-accent">
      {titleOf(id, book)}
    </Link>
  );
}

function BookTitle({ id, book }: { id: number; book: Pick<BookResponse, "title" | "author"> | undefined }) {
  return (
    <Link href={`/books/${id}`} className="group block min-w-0">
      <TwoLine className="max-w-[10rem] xl:max-[90rem]:max-w-[18rem]" primary={<span className="transition-colors group-hover:text-accent">{titleOf(id, book)}</span>} secondary={book?.author} />
    </Link>
  );
}

/** Long names are cut short so a row stays one line high. */
const memberCell = "max-w-[9rem] xl:max-[90rem]:max-w-[14rem] whitespace-nowrap [&>span]:truncate";

/** Hidden while two panels share a row and space is tightest (1440 to 1536px). */
const roomy = "min-[90rem]:max-2xl:hidden";

const Money = ({ children }: { children: React.ReactNode }) => <span className="font-medium text-ink">{children}</span>;

function OverdueLoans() {
  const q = { page: 0, size: 5, sort: "dueDate,asc" };
  const query = useQuery({ queryKey: [...queryKeys.loans, "overview", "overdue", q], queryFn: () => loansApi.overdue(q) });
  const rows = query.data?.content ?? [];
  const books = useBooksById(rows.map((l) => l.bookId));
  const members = useMembersById(rows.map((l) => l.userId));

  const columns: Column<BookLoan>[] = [
    { key: "book", header: "Book", cell: (l) => <BookTitle id={l.bookId} book={books.get(l.bookId)} /> },
    { key: "member", header: "Member", cell: (l) => <MemberLink id={l.userId} member={members.get(l.userId)} className={memberCell} /> },
    {
      key: "due",
      header: "Due",
      cell: (l) => (
        <div className="whitespace-nowrap">
          <div className="tnum">{formatDate(l.dueDate)}</div>
          <div className="text-[0.8125rem] text-danger">{dueLabel(l.dueDate)}</div>
        </div>
      ),
    },
    { key: "fine", header: "Fine", align: "right", cell: (l) => <Money>{formatMoney(l.estimatedFine)}</Money> },
  ];

  return (
    <Panel className="min-w-0 overflow-hidden">
      <PanelHeader
        title="Overdue loans"
        description="Longest overdue first, with the fine so far"
        actions={
          <PanelLink href="/desk/loans?status=OVERDUE" label="View all overdue loans">
            View all
          </PanelLink>
        }
      />
      <PanelTable
        query={query}
        columns={columns}
        summary={(l) => ({
          primary: <BookLink id={l.bookId} book={books.get(l.bookId)} />,
          secondary: (
            <>
              {members.get(l.userId)?.fullName ?? `Member ${l.userId}`} · <span className="text-danger">{dueLabel(l.dueDate)}</span>
            </>
          ),
          value: <Money>{formatMoney(l.estimatedFine)}</Money>,
        })}
        caption="Overdue loans"
        empty={{ title: "Nothing is overdue", description: "Every book that’s out is still within its loan." }}
      />
    </Panel>
  );
}

function FinesToCollect() {
  const q = { page: 0, size: 5, sort: "amount,desc" };
  const query = useQuery({ queryKey: [...queryKeys.fines, "overview", "pending", q], queryFn: () => finesApi.all("PENDING", q) });
  const members = useMembersById((query.data?.content ?? []).map((f) => f.userId));

  const columns: Column<Fine>[] = [
    { key: "member", header: "Member", cell: (f) => <MemberLink id={f.userId} member={members.get(f.userId)} className={memberCell} /> },
    {
      key: "for",
      header: "For",
      cell: (f) => <TwoLine className="max-w-[10rem] xl:max-[90rem]:max-w-[18rem]" primary={<span className="font-normal text-ink-soft">{f.bookTitle}</span>} secondary={FINE_TYPE[f.type]} />,
    },
    { key: "added", header: "Added", cell: (f) => <span className="whitespace-nowrap tnum">{formatDate(f.createdAt)}</span>, className: roomy },
    { key: "owed", header: "Owed", align: "right", cell: (f) => <Money>{formatMoney(f.outstandingAmount)}</Money> },
  ];

  return (
    <Panel className="min-w-0 overflow-hidden">
      <PanelHeader
        title="Fines to collect"
        description="Largest first"
        actions={
          <PanelLink href="/desk/fines?status=PENDING&sort=amount,desc" label="View all fines to collect">
            View all
          </PanelLink>
        }
      />
      <PanelTable
        query={query}
        columns={columns}
        summary={(f) => ({
          primary: <MemberLink id={f.userId} member={members.get(f.userId)} className="max-w-full [&>span]:truncate" />,
          secondary: `${f.bookTitle} · ${FINE_TYPE[f.type]}`,
          value: <Money>{formatMoney(f.outstandingAmount)}</Money>,
        })}
        caption="Fines to collect"
        empty={{ title: "No fines to collect", description: "Every fine has been paid or waived." }} />
    </Panel>
  );
}

function RecentPayments() {
  const q = { page: 0, size: 5, sort: "id,desc" };
  const query = useQuery({ queryKey: [...queryKeys.payments, "overview", "recent", q], queryFn: () => paymentsApi.all(undefined, q) });
  const members = useMembersById((query.data?.content ?? []).map((p) => p.userId));

  const columns: Column<Payment>[] = [
    {
      key: "date",
      header: "Date",
      cell: (p) => <span className="whitespace-nowrap tnum">{formatDate(p.initiatedPaymentAt ?? p.completedPaymentAt)}</span>,
    },
    {
      key: "member",
      header: "Member",
      cell: (p) => (
        <div>
          <MemberLink id={p.userId} member={members.get(p.userId)} className={memberCell} />
          <div className="text-[0.8125rem] text-muted">{PAYMENT_TYPE[p.paymentType]}</div>
        </div>
      ),
    },
    { key: "status", header: "Status", cell: (p) => <PaymentBadge status={p.paymentStatus} /> },
    { key: "amount", header: "Amount", align: "right", cell: (p) => <Money>{formatMoney(p.amount, p.currency)}</Money> },
  ];

  return (
    <Panel className="min-w-0 overflow-hidden">
      <PanelHeader
        title="Recent payments"
        description="Online payments, newest first"
        actions={
          <PanelLink href="/desk/payments" label="View all payments">
            View all
          </PanelLink>
        }
      />
      <PanelTable
        query={query}
        columns={columns}
        summary={(p) => ({
          primary: <MemberLink id={p.userId} member={members.get(p.userId)} className="max-w-full [&>span]:truncate" />,
          secondary: `${PAYMENT_TYPE[p.paymentType]} · ${formatDate(p.initiatedPaymentAt ?? p.completedPaymentAt)}`,
          value: (
            <>
              <Money>{formatMoney(p.amount, p.currency)}</Money>
              <PaymentBadge status={p.paymentStatus} />
            </>
          ),
        })}
        caption="Recent payments"
        empty={{ title: "No payments yet", description: "Online payments for memberships and fines show up here." }} />
    </Panel>
  );
}

function Copies({ book }: { book: BookResponse }) {
  return (
    <span className={cn("whitespace-nowrap", book.availableCopies === 0 && "text-danger")}>
      {formatNumber(book.availableCopies)} of {formatNumber(book.totalCopies)}
    </span>
  );
}

function DeskRecentlyAdded() {
  const recent = useRecentBooks();

  const columns: Column<BookResponse>[] = [
    { key: "title", header: "Title", cell: (b) => <BookTitle id={b.id} book={b} /> },
    { key: "genre", header: "Genre", cell: (b) => <span className="whitespace-nowrap">{b.genreName}</span> },
    {
      key: "copies",
      header: "On the shelf",
      align: "right",
      cell: (b) => <Copies book={b} />,
    },
    { key: "added", header: "Added", align: "right", cell: (b) => <span className="whitespace-nowrap">{formatDate(b.createdAt)}</span>, className: roomy },
  ];

  return (
    <Panel className="min-w-0 overflow-hidden">
      <PanelHeader title="Recently added" description="The newest books in the catalogue" actions={<PanelLink href="/books?sort=createdAt,desc">See all</PanelLink>} />
      <PanelTable
        query={recent}
        columns={columns}
        summary={(b) => ({
          primary: <BookLink id={b.id} book={b} />,
          secondary: b.author,
          value: <Copies book={b} />,
        })}
        caption="Recently added"
        empty={{ title: "The shelves are empty", description: "Add your first book, or import up to 20 at once." }}
      />
    </Panel>
  );
}

function DeskGenres() {
  const top = useTopGenres();

  return (
    <Panel className="min-w-0 overflow-hidden min-[90rem]:self-start">
      <PanelHeader title="Browse by genre" description="In display order" actions={<PanelLink href="/genres">All genres</PanelLink>} />
      {top.isPending ? (
        <div role="status" aria-label="Loading genres" className="grid sm:grid-cols-2">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="border-b border-rule px-4 py-3 sm:px-5">
              <div className="skeleton h-4 w-1/2 rounded" />
            </div>
          ))}
        </div>
      ) : top.isError ? (
        <p className="px-4 py-6 text-sm text-danger sm:px-5">{errorMessage(top.error)}</p>
      ) : top.data.empty ? (
        <p className="px-4 py-6 text-sm text-muted sm:px-5">No genres yet.</p>
      ) : (
        // Two columns of rows; the last row's rule is hidden under the panel's edge.
        <ul className="-mb-px grid sm:grid-cols-2 sm:[&>li:nth-child(odd)]:border-r">
          {top.data.content.map((g) => (
            <li key={g.id} className="border-b border-rule">
              <Link
                href={`/books?genreId=${g.id}`}
                className="group flex items-center justify-between gap-4 px-4 py-2.5 text-sm transition-colors hover:bg-sunk/50 sm:px-5"
              >
                <span className="min-w-0 truncate font-medium text-ink group-hover:text-accent">{g.name}</span>
                <span className="shrink-0 text-[0.8125rem] text-muted tnum">{g.subGenres.length > 0 ? plural(g.subGenres.length, "sub-genre") : ""}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
