"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import {
  AlarmClock,
  ArrowRight,
  BookCheck,
  BookOpen,
  BookPlus,
  FileUp,
  FolderPlus,
  HandCoins,
  IdCard,
  Library,
  Receipt,
  RotateCcw,
  Tags,
  Users,
  type LucideIcon,
} from "lucide-react";
import { booksApi, finesApi, genresApi, loansApi, paymentsApi, usersApi } from "@/lib/api/endpoints";
import { ApiError, errorMessage } from "@/lib/api/client";
import type { BookLoan, BookResponse, Fine, PageResponse, Payment } from "@/lib/api/types";
import { queryKeys, useBooksById, useMyFineSummary, useMyOpenLoans, useMySubscription } from "@/lib/hooks";
import { useSession } from "@/lib/auth/use-session";
import { cn, dueLabel, formatDate, formatMoney, formatNumber, greeting, plural } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { EmptyState, PageHeader, Panel, PanelHeader, StatCard } from "@/components/ui/misc";
import { Table, TwoLine, type Column } from "@/components/ui/data-table";
import { BookCard, BookGrid, BookGridSkeleton } from "@/components/book/book-bits";
import { FINE_TYPE, PAYMENT_TYPE, PaymentBadge, loanStatus } from "@/components/library/status";
import { LoanCover, OpenLoan, dueTone, shortDate } from "@/components/member/loans";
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
  return (
    <div className="space-y-12 sm:space-y-16">
      <MemberOpening />
      <RecentlyAdded />
      <div className="grid gap-x-10 gap-y-12 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <TopGenres />
        <Section id="isbn-heading" title="Look up an ISBN" className="lg:self-start">
          <div className="rounded-lg border border-rule bg-surface p-4 shadow-card sm:p-5">
            <p className="text-sm leading-6 text-muted">The number by the barcode on the back cover, or on the copyright page.</p>
            <IsbnForm className="mt-3" />
          </div>
        </Section>
      </div>
    </div>
  );
}

function loansSentence(loans: BookLoan[]) {
  if (loans.length === 0) return "You have nothing on loan.";
  const late = loans.filter((l) => loanStatus(l) === "OVERDUE").length;
  const have = `You have ${plural(loans.length, "book")} on loan`;
  if (late === loans.length) return `${have}, ${late === 1 ? "and it’s late" : "all late"}.`;
  if (late > 0) return `${have}, ${late} of them late.`;
  return `${have}. ${loans.length === 1 ? "It’s" : "The first is"} due back on ${shortDate(loans[0].dueDate)}.`;
}

function MemberOpening() {
  const { user } = useSession();
  const firstName = user?.fullName.split(" ")[0] ?? "";
  const loans = useMyOpenLoans();
  const subscription = useMySubscription();
  const fines = useMyFineSummary();
  const sub = subscription.data;
  const owed = fines.data && fines.data.pendingCount > 0 ? fines.data : null;

  const membership = sub !== undefined && (
    <Standing
      key="membership"
      href="/membership"
      label="Membership"
      icon={IdCard}
      title={sub?.valid ? sub.planName : sub ? `${sub.planName} has ended` : "You’re not on a plan yet"}
      detail={
        sub?.valid
          ? `${(sub.daysRemaining ?? 0) > 0 ? `${plural(sub.daysRemaining ?? 0, "day")} left` : "Ends within a day"}, until ${formatDate(sub.endTime)}`
          : "You need one to borrow books"
      }
      action={sub?.valid ? "See membership" : "Choose a plan"}
    />
  );
  const fineCard = owed ? (
    <Standing
      key="fines"
      href="/fines"
      label="Fines"
      icon={Receipt}
      title={`You owe ${formatMoney(owed.totalPending)}`}
      detail={`${plural(owed.pendingCount, "fine")} to pay before you can borrow or renew`}
      action="Pay fines"
      alert
    />
  ) : (
    fines.data && (
      <Standing key="fines" href="/fines" label="Fines" icon={Receipt} title="Nothing to pay" detail="No fines on your account" action="See fines" />
    )
  );
  // What needs doing comes first.
  const cards = owed ? [fineCard, membership] : [membership, fineCard];

  return (
    <div>
      <header className="animate-rise [animation-duration:500ms]">
        <h1 className="text-2xl font-semibold tracking-tight text-ink wrap-break-word sm:text-3xl">
          {greeting()}, {firstName}
        </h1>
        {/* A space holds the line so the page doesn't jump when the answer comes. */}
        <p className="mt-1.5 min-h-6 text-[0.9375rem] leading-6 text-muted">{loans.data ? loansSentence(loans.data) : loans.isError ? "Here’s your library." : " "}</p>
      </header>

      <PendingNotice kind="membership" className="mt-6" />
      <PendingNotice kind="fine" className="mt-6" />

      {/* Where you stand: each card is about your account and leads to the page behind it. */}
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 sm:mt-8">
        {subscription.isPending || fines.isPending ? (
          <>
            <StandingSkeleton />
            <StandingSkeleton />
          </>
        ) : (
          cards
        )}
      </ul>

      {loans.data && loans.data.length > 0 && <OnLoanNow loans={loans.data} />}
    </div>
  );
}

function Standing({
  href,
  label,
  icon: Icon,
  title,
  detail,
  action,
  alert,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  title: string;
  detail: string;
  action: string;
  alert?: boolean;
}) {
  return (
    <li className="animate-rise [animation-delay:120ms] [animation-duration:550ms]">
      <Link
        href={href}
        className={cn(
          "group flex h-full flex-col rounded-lg border bg-surface p-5 shadow-card transition-colors duration-200",
          alert ? "border-danger/30 hover:border-danger/60" : "border-rule hover:border-rule-strong",
        )}
      >
        <span className="flex items-center gap-2.5 text-[0.8125rem] font-medium text-muted">
          <span className={cn("inline-flex size-7 items-center justify-center rounded-md", alert ? "bg-danger-soft text-danger" : "bg-sunk text-ink-soft")}>
            <Icon className="size-4" aria-hidden="true" />
          </span>
          {label}
        </span>
        <span className={cn("mt-3 text-xl font-semibold tracking-tight wrap-break-word", alert ? "text-danger" : "text-ink")}>{title}</span>
        <span className="mt-1 text-sm leading-6 text-muted">{detail}</span>
        <span className="mt-auto inline-flex items-center gap-1 pt-4 text-sm font-medium text-accent">
          {action}
          <ArrowRight className="size-3.5 transition-transform duration-300 ease-expo group-hover:translate-x-1" aria-hidden="true" />
        </span>
      </Link>
    </li>
  );
}

function StandingSkeleton() {
  return (
    <li className="rounded-lg border border-rule bg-surface p-5 shadow-card" aria-hidden="true">
      <div className="skeleton h-7 w-28 rounded-md" />
      <div className="skeleton mt-3 h-6 w-2/5 rounded" />
      <div className="skeleton mt-2 h-4 w-3/5 rounded" />
      <div className="skeleton mt-5 h-4 w-24 rounded" />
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
    className: "mt-12 sm:mt-14",
    aside: <TextLink href="/loans">{loans.length > SHOWN ? `See all ${loans.length}` : "See loans"}</TextLink>,
  };

  // One or two books get the room to show their dates; more line up as a shelf.
  if (shown.length <= 2) {
    return (
      <Section {...heading}>
        <div className={cn("grid gap-x-12 gap-y-10", shown.length > 1 && "xl:grid-cols-2")}>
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
      <ul className="scroll-strip -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-x-6 sm:gap-y-10 sm:overflow-visible sm:px-0 lg:grid-cols-5">
        {shown.map((loan, i) => {
          const book = books.get(loan.bookId);
          return (
            <li key={loan.id} className="w-[58vw] max-w-56 shrink-0 snap-start scroll-ml-4 sm:w-auto sm:max-w-none">
              <Link href={`/books/${loan.bookId}`} className="group block focus-visible:outline-offset-4">
                <div className="animate-cover-in" style={{ animationDelay: `${i * 90}ms` }}>
                  <CoverSource bookId={loan.bookId}>
                    <LoanCover book={book} interactive />
                  </CoverSource>
                </div>
                <p className={cn("mt-3 text-[0.8125rem] font-medium", dueTone(loan))}>{dueLabel(loan.dueDate)}</p>
                <p className="mt-0.5 text-[0.9375rem] font-semibold leading-snug text-ink line-clamp-2 wrap-break-word transition-colors group-hover:text-accent">
                  {book?.title ?? " "}
                </p>
                {book && <p className="mt-0.5 truncate text-[0.8125rem] text-muted">{book.author}</p>}
              </Link>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

/**
 * Two-up on phones shows the newest four; "See all" covers the rest. They're taken out of the flow and made
 * invisible rather than display: none, which would replay every cover's entrance whenever the width crosses over.
 */
const RECENT_ON_PHONES = "max-[30rem]:[&>:nth-child(n+5)]:invisible max-[30rem]:[&>:nth-child(n+5)]:absolute max-[30rem]:[&>:nth-child(n+5)]:size-0 max-[30rem]:[&>:nth-child(n+5)]:overflow-hidden";

function RecentlyAdded() {
  const recent = useRecentBooks();

  return (
    <Section id="recent-heading" title="Recently added" aside={<TextLink href="/books?sort=createdAt,desc">See all</TextLink>}>
      {recent.isPending ? (
        <BookGridSkeleton count={10} className={RECENT_ON_PHONES} />
      ) : recent.isError ? (
        <p className="text-sm text-danger">{errorMessage(recent.error)}</p>
      ) : recent.data.empty ? (
        <EmptyState title="The shelves are empty" description="No books have been added yet." />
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
  const top = useTopGenres();

  return (
    <Section id="genres-heading" title="Browse by genre" aside={<TextLink href="/genres">All genres</TextLink>}>
      {top.isPending ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="skeleton h-20 rounded-lg" />
          ))}
        </div>
      ) : top.isError ? (
        <p className="text-sm text-danger">{errorMessage(top.error)}</p>
      ) : top.data.empty ? (
        <p className="text-sm text-muted">No genres yet.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {top.data.content.map((g) => (
            <li key={g.id}>
              <Link
                href={`/books?genreId=${g.id}`}
                className="group flex h-full min-h-20 flex-col justify-between gap-2 rounded-lg border border-rule bg-surface p-4 shadow-card transition-[border-color,translate] duration-300 ease-expo hover:-translate-y-0.5 hover:border-rule-strong"
              >
                <span className="font-medium leading-snug text-ink wrap-break-word transition-colors group-hover:text-accent">{g.name}</span>
                <span className="flex items-center justify-between gap-2 text-[0.8125rem] text-muted">
                  <span>{g.subGenres.length > 0 && plural(g.subGenres.length, "sub-genre")}</span>
                  <ArrowRight
                    className="size-3.5 shrink-0 -translate-x-1 opacity-0 transition-[opacity,translate] duration-300 ease-expo group-hover:translate-x-0 group-hover:opacity-100"
                    aria-hidden="true"
                  />
                </span>
              </Link>
            </li>
          ))}
        </ul>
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
