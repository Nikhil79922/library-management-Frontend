"use client";

import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { loansApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import type { BookLoan, BookResponse } from "@/lib/api/types";
import { queryKeys, useFinePolicy, useMyFineSummary } from "@/lib/hooks";
import { cn, daysUntil, formatDate, formatMoney, plural } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CoverSource } from "@/components/motion/cover-morph";
import { BookCover } from "@/components/book/book-cover";
import { bindingFor } from "@/lib/cover";

const monthFmt = new Intl.DateTimeFormat("en", { month: "short" });

/** "YYYY-MM-DD" is a calendar day, read in local time; anything longer is a moment. */
function toDate(value: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(value);
}

/** "22 Dec": for due dates, which are never more than weeks away. Day first, as dates are read in India. */
export function shortDate(iso: string) {
  const d = toDate(iso);
  return Number.isNaN(d.getTime()) ? "" : `${d.getDate()} ${monthFmt.format(d)}`;
}

/** "8 Dec" in the current year, "8 Dec 2025" before it: for the dates in a list of loans or fines. */
export function dayDate(iso: string | null | undefined, now = new Date()) {
  if (!iso) return "—";
  const d = toDate(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.getFullYear() === now.getFullYear() ? shortDate(iso) : `${shortDate(iso)} ${d.getFullYear()}`;
}

/** Beneath a due date, in plain words: "in 8 days", "Due tomorrow", "Due today", "3 days late". */
export function dueWhen(loan: Pick<BookLoan, "overdue" | "dueDate">, now = new Date()) {
  const days = daysUntil(loan.dueDate, now);
  if (loan.overdue || toDate(loan.dueDate) < now) {
    if (days < 0) return `${plural(-days, "day")} late`;
    return days === 0 ? "Due earlier today" : "Late";
  }
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `in ${plural(days, "day")}`;
}

export function dueTone(loan: Pick<BookLoan, "overdue" | "dueDate">) {
  if (loan.overdue) return "text-danger";
  return daysUntil(loan.dueDate) <= 3 ? "text-warn" : "text-muted";
}

export const canRenew = (loan: BookLoan) =>
  loan.status === "CHECKED_OUT" && !loan.overdue && loan.renewalCount < loan.maxRenewalCount;

/** The cover behind a loan, or a placeholder of the same size until the book's record arrives. */
export function LoanCover({ book, interactive, className }: { book: BookResponse | undefined; interactive?: boolean; className?: string }) {
  if (!book) return <div className={cn("skeleton aspect-2/3 w-full rounded-sm", className)} />;
  return (
    <BookCover
      title={book.title}
      author={book.author}
      genre={book.genreName}
      seed={`${book.title}|${book.isbn}`}
      coverImageUrl={book.coverImageUrl}
      interactive={interactive}
      className={className}
    />
  );
}

export function RenewButton({
  loan,
  title,
  size = "sm",
  variant = "secondary",
  className,
}: {
  loan: BookLoan;
  title: string | undefined;
  size?: "sm" | "md";
  variant?: "primary" | "secondary";
  className?: string;
}) {
  const queryClient = useQueryClient();
  const renew = useMutation({
    mutationFn: () => loansApi.renew(loan.id),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.loans });
      toast.success(title ? `Renewed “${title}”` : "Renewed", { description: `It’s now due back on ${formatDate(updated.dueDate)}.` });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
  return (
    <Button
      variant={variant}
      size={size}
      className={className}
      loading={renew.isPending}
      onClick={() => renew.mutate()}
      aria-label={title ? `Renew ${title}` : undefined}
    >
      Renew
    </Button>
  );
}

/** How far through its loan a book is: a slim line from the day it was borrowed to the day it's due. */
function LoanSpan({ loan }: { loan: BookLoan }) {
  const total = toDate(loan.dueDate).getTime() - toDate(loan.checkoutDate).getTime();
  const days = Math.max(1, Math.round(total / 86_400_000));
  const left = daysUntil(loan.dueDate);
  const gone = loan.overdue ? 1 : Math.min(1, Math.max(0.03, (days - left) / days));
  const fill = loan.overdue ? "bg-danger" : left <= 3 ? "bg-warn" : "bg-accent";
  return (
    <div>
      <div aria-hidden="true" className="relative h-[3px] w-full overflow-hidden rounded-full bg-sunk">
        <div className="absolute inset-y-0 left-0" style={{ width: `${gone * 100}%` }}>
          <div className={cn("h-full origin-left animate-rule-in rounded-full [animation-delay:350ms]", fill)} />
        </div>
      </div>
      <p className="mt-2 flex justify-between gap-3 text-xs text-muted tnum">
        <span>Borrowed {dayDate(loan.checkoutDate)}</span>
        <span>{days}-day loan</span>
      </p>
    </div>
  );
}

/** Renewals as marks: a filled one for each still to use, a ring for each used. */
function Renewals({ loan }: { loan: BookLoan }) {
  const max = Math.max(0, loan.maxRenewalCount);
  const left = Math.max(0, max - loan.renewalCount);
  if (max === 0) return <span className="text-[0.8125rem] text-muted">This loan can’t be renewed</span>;
  return (
    <span className="inline-flex items-center gap-2 text-[0.8125rem] font-medium text-ink-soft">
      <span aria-hidden="true" className="flex gap-1">
        {Array.from({ length: Math.min(max, 6) }, (_, i) => (
          <span key={i} className={cn("size-2 rounded-full", i < left ? "bg-accent" : "border border-rule-strong")} />
        ))}
      </span>
      {left === 0 ? "No renewals left" : `${plural(left, "renewal")} left`}
    </span>
  );
}

/** What can be done about a loan: renew it, or the plain reason why not. */
function SlipFooter({ loan, title }: { loan: BookLoan; title: string | undefined }) {
  const { renewalExtensionDays } = useFinePolicy();
  const fines = useMyFineSummary();
  const owed = fines.data?.pendingCount ? fines.data.totalPending : 0;
  // Offered once it's known nothing is owed (or the summary couldn't say): the button doesn't flash up and vanish.
  const offer = canRenew(loan) && owed === 0 && !fines.isPending;

  let reason: React.ReactNode = null;
  if (loan.overdue) {
    reason = (
      <p className="text-[0.8125rem] leading-5 text-danger">
        It’s late, so it can’t be renewed. Bring it back to the desk
        {loan.estimatedFine > 0 ? `. The late fine is ${formatMoney(loan.estimatedFine)} so far.` : "."}
      </p>
    );
  } else if (loan.status === "CHECKED_OUT" && loan.renewalCount >= loan.maxRenewalCount) {
    reason = <p className="text-[0.8125rem] leading-5 text-muted">Bring it back by {shortDate(loan.dueDate)}.</p>;
  } else if (owed > 0 && canRenew(loan)) {
    reason = (
      <p className="text-[0.8125rem] leading-5 text-muted">
        Pay your {formatMoney(owed)} in fines to renew it.{" "}
        <Link href="/fines" className="tap font-medium text-accent underline-offset-4 transition-colors hover:text-accent-hover hover:underline">
          Pay fines
        </Link>
      </p>
    );
  }

  return (
    <div className="flex min-h-15 flex-wrap items-center justify-between gap-x-5 gap-y-3 border-t border-dashed border-rule-strong px-4 py-3.5 @md:px-5">
      <div className="min-w-0 flex-1 basis-48">
        {loan.overdue ? (
          reason
        ) : (
          <>
            <Renewals loan={loan} />
            {reason ?? (canRenew(loan) && <p className="mt-0.5 text-[0.8125rem] leading-5 text-muted">Each renewal adds {plural(renewalExtensionDays, "day")}.</p>)}
          </>
        )}
      </div>
      {offer && <RenewButton loan={loan} title={title} size="md" />}
    </div>
  );
}

/** The bay behind a loan takes a little of its cover's cloth, so each book brings its own colour to the page. */
function bayColour(book: BookResponse | undefined) {
  if (!book) return "var(--surface-sunk)";
  return `color-mix(in oklab, ${bindingFor(`${book.title}|${book.isbn}`).cloth} 17%, var(--paper))`;
}

/**
 * A book that's out right now: its cover on a bay tinted by the cover's own cloth, and beside it a paper
 * date-due slip with the date itself, large, how far through the loan it is, and renewing.
 * It arranges itself by its own width (container queries), so it reads well on Loans, on Home, or in a narrow column.
 * `large` (a single loan with the whole width) sets cover, book and slip side by side.
 */
export function OpenLoan({ loan, book, large, index = 0 }: { loan: BookLoan; book: BookResponse | undefined; large?: boolean; index?: number }) {
  const late = loan.overdue;
  const soon = !late && daysUntil(loan.dueDate) <= 3;
  return (
    <article className="@container rounded-2xl ring-1 ring-rule ring-inset" style={{ backgroundColor: bayColour(book) }}>
      <div
        className={cn(
          "grid grid-cols-[5.5rem_minmax(0,1fr)] items-start gap-x-4 gap-y-5 p-4",
          "@md:grid-cols-[8.5rem_minmax(0,1fr)] @md:gap-x-6 @md:p-6 @xl:grid-cols-[10rem_minmax(0,1fr)]",
          large && "@4xl:grid-cols-[12rem_minmax(0,1fr)_minmax(0,25rem)] @4xl:gap-x-10 @4xl:p-8",
        )}
      >
        <Link
          href={`/books/${loan.bookId}`}
          aria-hidden="true"
          tabIndex={-1}
          className={cn("group block @md:row-span-2", large && "@4xl:row-span-1")}
        >
          <div className="animate-cover-in" style={{ animationDelay: `${60 + index * 110}ms` }}>
            <div className="transition-transform duration-300 ease-out group-hover:-translate-y-0.5">
              <CoverSource bookId={loan.bookId}>
                <LoanCover book={book} />
              </CoverSource>
            </div>
          </div>
        </Link>

        <div className={cn("min-w-0 self-center @md:self-start", large && "@4xl:self-center")}>
          <h3 className={cn("font-heading text-lg font-semibold leading-snug tracking-[-0.01em] text-ink wrap-break-word @md:text-[1.375rem]", large && "@4xl:text-[1.75rem] @4xl:leading-tight")}>
            <Link href={`/books/${loan.bookId}`} className="tap inline-block transition-colors hover:text-accent">
              {book?.title ?? `Book ${loan.bookId}`}
            </Link>
          </h3>
          {book ? <p className="mt-1 text-sm text-ink-soft wrap-break-word">{book.author}</p> : <div className="skeleton mt-2 h-3.5 w-28 rounded" />}
          {large && book?.description && (
            <div className="mt-4 hidden @4xl:block">
              <p className="max-w-[46ch] font-heading text-[0.9375rem] leading-relaxed text-ink-soft line-clamp-4">{book.description}</p>
            </div>
          )}
        </div>

        {/* The slip: paper, with a brass double rule at its head, and the date itself as large as it will go. */}
        <div
          className={cn("col-span-2 animate-rise @md:col-span-1 @md:col-start-2", large && "@4xl:col-start-3 @4xl:row-start-1")}
          style={{ animationDelay: `${180 + index * 110}ms`, animationDuration: "800ms" }}
        >
          <div className="relative overflow-hidden rounded-lg bg-surface shadow-pop">
            <span aria-hidden="true" className="absolute inset-x-4 top-2.5 h-[3px] border-y border-brass/80 @md:inset-x-5" />
            <div className="px-4 pb-4 pt-6 @md:px-5 @md:pb-5 @md:pt-7">
              <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
                <div>
                  <p className="text-[0.8125rem] text-muted">Due back</p>
                  <p
                    className={cn(
                      "mt-1.5 whitespace-nowrap font-heading text-[2.75rem] font-semibold leading-none tracking-[-0.025em] tnum @md:text-[3.25rem]",
                      large && "@4xl:text-[4rem]",
                      late ? "text-danger" : "text-ink",
                    )}
                  >
                    <span className="line-mask" style={{ "--i": 2 + index } as React.CSSProperties}>
                      {/* Keyed by the date, so a renewal rolls the new one in. */}
                      <span key={loan.dueDate}>{shortDate(loan.dueDate)}</span>
                    </span>
                  </p>
                </div>
                <p className={cn("pb-1 text-[0.9375rem] font-medium", late ? "text-danger" : soon ? "text-warn" : "text-ink-soft")}>{dueWhen(loan)}</p>
              </div>
              <div className="mt-5">
                <LoanSpan loan={loan} />
              </div>
            </div>
            <SlipFooter loan={loan} title={book?.title} />
          </div>
        </div>
      </div>
    </article>
  );
}

/** Stands in for an OpenLoan while loans load. */
export function OpenLoanSkeleton({ large }: { large?: boolean }) {
  return (
    <div className="@container rounded-2xl bg-sunk/70 ring-1 ring-rule ring-inset" aria-hidden="true">
      <div
        className={cn(
          "grid grid-cols-[5.5rem_minmax(0,1fr)] items-start gap-x-4 gap-y-5 p-4 @md:grid-cols-[8.5rem_minmax(0,1fr)] @md:gap-x-6 @md:p-6 @xl:grid-cols-[10rem_minmax(0,1fr)]",
          large && "@4xl:grid-cols-[12rem_minmax(0,1fr)_minmax(0,25rem)] @4xl:gap-x-10 @4xl:p-8",
        )}
      >
        <div className={cn("skeleton aspect-2/3 w-full rounded-sm @md:row-span-2", large && "@4xl:row-span-1")} />
        <div className="self-center @md:self-start">
          <div className="skeleton h-5 w-3/5 rounded" />
          <div className="skeleton mt-2 h-3.5 w-2/5 rounded" />
        </div>
        <div className={cn("col-span-2 rounded-lg bg-surface p-5 shadow-card @md:col-span-1 @md:col-start-2", large && "@4xl:col-start-3 @4xl:row-start-1")}>
          <div className="skeleton h-3.5 w-16 rounded" />
          <div className="skeleton mt-3 h-11 w-36 rounded" />
          <div className="skeleton mt-6 h-[3px] w-full rounded-full" />
          <div className="skeleton mt-6 h-4 w-32 rounded" />
        </div>
      </div>
    </div>
  );
}
