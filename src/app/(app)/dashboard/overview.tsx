"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { BookPlus, FileUp, FolderPlus } from "lucide-react";
import { booksApi, finesApi, genresApi, loansApi, usersApi } from "@/lib/api/endpoints";
import { ApiError, errorMessage } from "@/lib/api/client";
import type { BookLoan, PageResponse } from "@/lib/api/types";
import { queryKeys, useBooksById, useMyFineSummary, useMyOpenLoans, useMySubscription } from "@/lib/hooks";
import { useSession } from "@/lib/auth/use-session";
import { cn, dueLabel, formatDate, formatMoney, formatNumber, greeting, plural } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { EmptyState, Lines } from "@/components/ui/misc";
import { BookCard, BookGrid, BookGridSkeleton } from "@/components/book/book-bits";
import { RollingNumber } from "@/components/motion/rolling-number";
import { loanStatus } from "@/components/library/status";
import { LoanCover, OpenLoan, dueTone, shortDate } from "@/components/member/loans";
import { CoverSource } from "@/components/motion/cover-morph";
import { PendingNotice } from "@/components/member/payment";
import { Section, TextLink } from "@/components/member/section";

export function Overview() {
  const { canManage } = useSession();
  return (
    <div className="space-y-20 sm:space-y-32">
      {canManage ? <DeskOpening /> : <MemberOpening />}
      <RecentlyAdded />
      <div className="grid gap-x-20 gap-y-20 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <TopGenres />
        <IsbnLookup />
      </div>
    </div>
  );
}

function Greeting({ children, actions }: { children?: React.ReactNode; actions?: React.ReactNode }) {
  const { user } = useSession();
  const firstName = user?.fullName.split(" ")[0] ?? "";
  return (
    <header className="relative pb-9 pt-2 sm:pb-14 sm:pt-6">
      <h1 className="font-display text-[clamp(3.25rem,min(11.5vw,24dvh),11rem)] leading-[0.92] text-ink wrap-break-word">
        <Lines lines={[`${greeting()},`, firstName]} />
      </h1>
      <div className="mt-7 flex flex-wrap items-end justify-between gap-x-12 gap-y-6 sm:mt-10">
        <div className="max-w-[56ch] animate-rise text-lg leading-relaxed text-muted [animation-delay:260ms] sm:text-xl">{children}</div>
        {actions && <div className="flex animate-rise flex-wrap gap-2 [animation-delay:340ms]">{actions}</div>}
      </div>
      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-px origin-left animate-rule-in bg-rule-strong" />
    </header>
  );
}

/* ---------------- Members ---------------- */

function loansSentence(loans: BookLoan[]) {
  if (loans.length === 0) return "You have nothing on loan.";
  const late = loans.filter((l) => loanStatus(l) === "OVERDUE").length;
  const have = `You have ${plural(loans.length, "book")} on loan`;
  if (late === loans.length) return `${have}, ${late === 1 ? "and it’s late" : "all late"}.`;
  if (late > 0) return `${have}, ${late} of them late.`;
  return `${have}. ${loans.length === 1 ? "It’s" : "The first is"} due back on ${shortDate(loans[0].dueDate)}.`;
}

function MemberOpening() {
  const loans = useMyOpenLoans();
  const subscription = useMySubscription();
  const fines = useMyFineSummary();
  const sub = subscription.data;
  const owed = fines.data && fines.data.pendingCount > 0 ? fines.data : null;

  return (
    <div>
      <Greeting>
        {/* A space holds the line so the page doesn't jump when the answer comes. */}
        <p>{loans.data ? loansSentence(loans.data) : loans.isError ? "Here’s your library." : " "}</p>
      </Greeting>

      <PendingNotice kind="membership" className="mt-8" />
      <PendingNotice kind="fine" className="mt-8" />

      {/* Where you stand: each line is a sentence about your account and leads to the page behind it. */}
      <ul>
        {owed && (
          <Standing
            href="/fines"
            title={`You owe ${formatMoney(owed.totalPending)}`}
            detail={`${plural(owed.pendingCount, "fine")} to pay before you can borrow or renew`}
            action="Pay fines"
            alert
          />
        )}
        {sub !== undefined && (
          <Standing
            href="/membership"
            title={sub?.valid ? sub.planName : sub ? `${sub.planName} has ended` : "You’re not on a plan yet"}
            detail={
              sub?.valid
                ? `${(sub.daysRemaining ?? 0) > 0 ? `${plural(sub.daysRemaining ?? 0, "day")} left` : "Ends within a day"}, until ${formatDate(sub.endTime)}`
                : "You need one to borrow books"
            }
            action={sub?.valid ? "See membership" : "Choose a plan"}
          />
        )}
      </ul>

      {loans.data && loans.data.length > 0 && <OnLoanNow loans={loans.data} />}
    </div>
  );
}

function Standing({ href, title, detail, action, alert }: { href: string; title: string; detail: string; action: string; alert?: boolean }) {
  return (
    <li className="animate-rise border-b border-rule">
      <Link href={href} className="group flex flex-wrap items-baseline justify-between gap-x-10 gap-y-1 py-6 sm:py-7">
        <span className={cn("font-display text-3xl leading-tight transition-colors sm:text-[2.5rem]", alert ? "text-danger" : "text-ink group-hover:text-accent")}>{title}</span>
        <span className="flex flex-wrap items-baseline gap-x-8 gap-y-1 text-muted">
          {detail}
          <span className="draw-link pb-0.5 text-accent">{action}</span>
        </span>
      </Link>
    </li>
  );
}

const SHOWN = 5;

function OnLoanNow({ loans }: { loans: BookLoan[] }) {
  const shown = loans.slice(0, SHOWN);
  const books = useBooksById(shown.map((l) => l.bookId));
  const heading = {
    id: "on-loan-heading",
    title: "On loan now",
    className: "mt-20 sm:mt-28",
    aside: <TextLink href="/loans">{loans.length > SHOWN ? `See all ${loans.length}` : "See loans"}</TextLink>,
  };

  // One or two books get the room to show their dates large; more line up as a shelf.
  if (shown.length <= 2) {
    return (
      <Section {...heading}>
        <div className={cn("grid gap-x-16 gap-y-12", shown.length > 1 && "xl:grid-cols-2")}>
          {shown.map((loan, i) => (
            <OpenLoan key={loan.id} loan={loan} book={books.get(loan.bookId)} index={i} />
          ))}
        </div>
      </Section>
    );
  }
  return (
    <Section {...heading}>
      {/* Phones: a strip to swipe, so the covers stay large. */}
      <ul className="scroll-strip -mx-4 flex snap-x gap-5 overflow-x-auto px-4 pb-6 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-x-8 sm:gap-y-12 sm:overflow-visible sm:px-0 lg:grid-cols-5">
        {shown.map((loan, i) => {
          const book = books.get(loan.bookId);
          return (
            <li key={loan.id} className="w-[62vw] max-w-60 shrink-0 snap-start scroll-ml-4 sm:w-auto sm:max-w-none">
              <Link href={`/books/${loan.bookId}`} className="group block focus-visible:outline-offset-4">
                <div className="animate-cover-in" style={{ animationDelay: `${i * 90}ms` }}>
                  <CoverSource bookId={loan.bookId}>
                    <LoanCover book={book} interactive />
                  </CoverSource>
                </div>
                <p className={cn("mt-4 text-sm", dueTone(loan))}>{dueLabel(loan.dueDate)}</p>
                <p className="mt-1 font-display text-[1.375rem] leading-tight text-ink line-clamp-2 wrap-break-word group-hover:text-accent">{book?.title ?? " "}</p>
              </Link>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

/* ---------------- Administrators ---------------- */

/** A listing's size, from the smallest page of it. */
const countOf = (load: (q: { page: number; size: number }) => Promise<PageResponse<unknown>>) => load({ page: 0, size: 1 }).then((p) => p.totalElements);

interface Figure {
  label: string;
  value: number | undefined;
  failed: boolean;
  href: string;
  alert?: boolean;
}

function DeskOpening() {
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
  const members = useQuery({ queryKey: [...queryKeys.users, "count"], queryFn: () => countOf(usersApi.list) });

  const figure = (label: string, href: string, q: { data: number | undefined; isError: boolean }, alert = false): Figure => ({
    label,
    href,
    value: q.data,
    failed: q.isError,
    alert: alert && (q.data ?? 0) > 0,
  });
  const desk = [
    figure("On loan", "/desk/loans", onLoan),
    figure("Overdue", "/desk/loans", overdue, true),
    figure("Fines to collect", "/desk/fines", fines),
    figure("Members", "/desk/members", members),
  ];
  const { data, isError } = catalogue;
  const shelves = [
    figure("Titles", "/books", { data: data?.titles, isError }),
    figure("Copies on the shelf", "/books?sort=availableCopies,desc", { data: data?.copies, isError }),
    figure("Genres", "/genres", { data: data?.genres, isError }),
  ];

  return (
    <div>
      <Greeting
        actions={
          <>
            <ButtonLink href="/books/new">
              <BookPlus className="size-4" /> Add a book
            </ButtonLink>
            <ButtonLink href="/books/import" variant="secondary">
              <FileUp className="size-4" /> Import
            </ButtonLink>
            <ButtonLink href="/genres?new=1" variant="secondary">
              <FolderPlus className="size-4" /> New genre
            </ButtonLink>
          </>
        }
      >
        <p>The desk and the shelves, as they stand now.</p>
      </Greeting>
      <div className="mt-14 grid gap-x-20 gap-y-16 sm:mt-20 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Figures id="desk-heading" title="At the desk" figures={desk} large />
        <Figures id="shelves-heading" title="On the shelves" figures={shelves} />
      </div>
    </div>
  );
}

function Figures({ id, title, figures, large }: { id: string; title: string; figures: Figure[]; large?: boolean }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-5 text-lg text-muted">
        {title}
      </h2>
      <dl className="border-t border-rule">
        {figures.map((f) => (
          <div key={f.label} className="group relative flex items-baseline justify-between gap-6 border-b border-rule py-4">
            <dt className={cn("font-display leading-none transition-colors group-hover:text-accent", large ? "text-3xl sm:text-[2.75rem]" : "text-2xl sm:text-3xl", f.alert ? "text-danger" : "text-ink")}>
              <Link href={f.href} className="after:absolute after:inset-0">
                {f.label}
              </Link>
            </dt>
            <dd className={cn("font-display leading-none tnum", large ? "text-6xl sm:text-[5.5rem]" : "text-5xl sm:text-6xl", f.alert ? "text-danger" : "text-ink")}>
              {f.value !== undefined ? (
                <RollingNumber value={formatNumber(f.value)} />
              ) : f.failed ? (
                <span className="font-sans text-sm text-muted">Couldn’t load</span>
              ) : (
                <span className="skeleton inline-block h-[0.9em] w-[1.4em]" />
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* ---------------- Everyone ---------------- */

/**
 * Two-up on phones shows the newest four; "See all" covers the rest. They're taken out of the flow and made
 * invisible rather than display: none, which would replay every cover's entrance whenever the width crosses over.
 */
const RECENT_ON_PHONES = "max-[30rem]:[&>:nth-child(n+5)]:invisible max-[30rem]:[&>:nth-child(n+5)]:absolute max-[30rem]:[&>:nth-child(n+5)]:size-0 max-[30rem]:[&>:nth-child(n+5)]:overflow-hidden";

function RecentlyAdded() {
  const { canManage } = useSession();
  const params = { page: 0, size: 10, sort: "createdAt,desc", active: true };
  const recent = useQuery({ queryKey: queryKeys.bookSearch(params), queryFn: () => booksApi.search(params) });

  return (
    <Section id="recent-heading" title="Recently added" aside={<TextLink href="/books?sort=createdAt,desc">See all</TextLink>}>
      {recent.isPending ? (
        <BookGridSkeleton count={10} className={RECENT_ON_PHONES} />
      ) : recent.isError ? (
        <p className="text-danger">{errorMessage(recent.error)}</p>
      ) : recent.data.empty ? (
        <EmptyState
          title="The shelves are empty"
          description={canManage ? "Add your first book, or import up to 20 at once." : "No books have been added yet."}
          action={canManage ? <ButtonLink href="/books/new">Add a book</ButtonLink> : undefined}
        />
      ) : (
        <BookGrid className={RECENT_ON_PHONES}>
          {recent.data.content.map((b, i) => (
            <BookCard key={b.id} book={b} index={i} />
          ))}
        </BookGrid>
      )}
    </Section>
  );
}

function TopGenres() {
  const top = useQuery({
    queryKey: queryKeys.topGenres,
    queryFn: () => genresApi.topOrder({ page: 0, size: 8 }),
  });

  return (
    <Section id="genres-heading" title="Browse by genre" aside={<TextLink href="/genres">All genres</TextLink>}>
      {top.isPending ? (
        <div className="divide-y divide-rule border-y border-rule">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="py-4">
              <div className="skeleton h-9 w-2/5" />
            </div>
          ))}
        </div>
      ) : top.isError ? (
        <p className="text-danger">{errorMessage(top.error)}</p>
      ) : top.data.empty ? (
        <p className="text-muted">No genres yet.</p>
      ) : (
        <ul className="divide-y divide-rule border-y border-rule">
          {top.data.content.map((g) => (
            <li key={g.id}>
              <Link href={`/books?genreId=${g.id}`} className="group flex items-baseline justify-between gap-4 py-3.5 text-ink transition-colors duration-500 hover:text-accent">
                <span className="min-w-0 transition-transform duration-500 ease-expo group-hover:translate-x-4 font-display text-3xl leading-tight wrap-break-word sm:text-4xl">{g.name}</span>
                {g.subGenres.length > 0 && <span className="shrink-0 text-sm text-muted">{plural(g.subGenres.length, "sub-genre")}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function IsbnLookup() {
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
    <Section id="isbn-heading" title="Look up an ISBN" className="lg:sticky lg:top-[calc(var(--header)+2.5rem)] lg:self-start">
      <p className="-mt-2 max-w-[40ch] leading-relaxed text-muted sm:-mt-4">The number by the barcode on the back cover, or on the copyright page.</p>
      <form onSubmit={lookup} className="mt-6 flex items-end gap-3" noValidate>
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
          className="h-13 rounded-none border-x-0 border-t-0 px-0 font-display text-2xl tnum focus:ring-0 pointer-fine:text-2xl"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "isbn-error" : undefined}
        />
        <Button type="submit" variant="secondary" loading={busy} className="shrink-0">
          Find
        </Button>
      </form>
      {error && (
        <p id="isbn-error" role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}
    </Section>
  );
}
