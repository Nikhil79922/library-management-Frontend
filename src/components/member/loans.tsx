"use client";

import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { loansApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import type { BookLoan, BookResponse } from "@/lib/api/types";
import { queryKeys } from "@/lib/hooks";
import { cn, daysUntil, dueLabel, formatDate, formatMoney } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CoverSource } from "@/components/motion/cover-morph";
import { BookCover } from "@/components/book/book-cover";

const dayFmt = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });

/** "Dec 25": for due dates, which are never more than weeks away. */
export function shortDate(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : dayFmt.format(d);
}

export function dueTone(loan: Pick<BookLoan, "overdue" | "dueDate">) {
  if (loan.overdue) return "text-danger";
  return daysUntil(loan.dueDate) <= 3 ? "text-warn" : "text-muted";
}

export const canRenew = (loan: BookLoan) =>
  loan.status === "CHECKED_OUT" && !loan.overdue && loan.renewalCount < loan.maxRenewalCount;

/** The cover behind a loan, or a placeholder of the same size until the book's record arrives. */
export function LoanCover({ book, interactive, className }: { book: BookResponse | undefined; interactive?: boolean; className?: string }) {
  if (!book) return <div className={cn("skeleton aspect-[2/3] w-full", className)} />;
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

export function RenewButton({ loan, title, className }: { loan: BookLoan; title: string | undefined; className?: string }) {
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
      variant="secondary"
      className={className}
      loading={renew.isPending}
      onClick={() => renew.mutate()}
      aria-label={title ? `Renew ${title}` : undefined}
    >
      Renew
    </Button>
  );
}

/** How much of the loan has gone by, drawn along a hairline. */
function LoanSpan({ loan }: { loan: BookLoan }) {
  const total = new Date(loan.dueDate).getTime() - new Date(loan.checkoutDate).getTime();
  const days = Math.max(1, Math.round(total / 86_400_000));
  const gone = loan.overdue ? 1 : Math.min(1, Math.max(0.02, (days - daysUntil(loan.dueDate)) / days));
  const fill = loan.overdue ? "bg-danger" : "bg-accent";
  return (
    <div aria-hidden="true" className="relative h-px w-full bg-rule-strong">
      <div className="absolute inset-y-0 left-0" style={{ width: `${gone * 100}%` }}>
        <div className={cn("h-px origin-left animate-rule-in [animation-delay:300ms]", fill)} />
      </div>
      <span
        className={cn("absolute top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 animate-[fade-in_300ms_ease-out_1.1s_backwards] rounded-full", fill)}
        style={{ left: `${gone * 100}%` }}
      />
    </div>
  );
}

/** A book that's out right now: its cover, and the date it's due back as the headline. */
export function OpenLoan({ loan, book, large, index = 0 }: { loan: BookLoan; book: BookResponse | undefined; large?: boolean; index?: number }) {
  return (
    <article
      className={cn(
        "grid items-stretch gap-5 sm:gap-9",
        large
          ? "grid-cols-[7.5rem_minmax(0,1fr)] sm:grid-cols-[13rem_minmax(0,1fr)] lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-16"
          : "grid-cols-[7.5rem_minmax(0,1fr)] sm:grid-cols-[11rem_minmax(0,1fr)]",
      )}
    >
      <Link href={`/books/${loan.bookId}`} aria-hidden="true" tabIndex={-1} className={"group block animate-cover-in"} style={{ animationDelay: `${120 + index * 110}ms` }}>
        <CoverSource bookId={loan.bookId}>
          <LoanCover book={book} interactive />
        </CoverSource>
      </Link>

      <div className="flex min-w-0 flex-col">
        <p className={dueTone(loan)}>{dueLabel(loan.dueDate)}</p>
        <p className={cn("mt-1 font-display leading-[0.95] text-ink tnum", large ? "text-[3.25rem] sm:text-7xl lg:text-[8rem]" : "text-[3.25rem] sm:text-7xl")}>
          <span className="line-mask" style={{ "--i": 1 + index } as React.CSSProperties}>
            {/* Keyed by the date, so a renewal rolls the new one in. */}
            <span key={loan.dueDate}>{shortDate(loan.dueDate)}</span>
          </span>
        </p>
        <h3 className="mt-4 font-display text-2xl leading-tight text-ink wrap-break-word sm:text-[1.75rem]">
          <Link href={`/books/${loan.bookId}`} className="tap inline-block transition-colors hover:text-accent">
            {book?.title ?? `Book ${loan.bookId}`}
          </Link>
        </h3>
        {book && <p className="mt-1 text-muted wrap-break-word">{book.author}</p>}

        <div className="mt-auto pt-6">
          <LoanSpan loan={loan} />
          <div className="mt-4 flex min-h-11 flex-wrap items-center justify-between gap-x-5 gap-y-3">
            <p className="text-sm text-muted">
              {loan.overdue
                ? `Return it to the desk before you borrow again. The fine is ${formatMoney(loan.estimatedFine)} so far`
                : loan.renewalCount >= loan.maxRenewalCount
                  ? "No renewals left"
                  : `${loan.renewalCount} of ${loan.maxRenewalCount} renewals used`}
            </p>
            {canRenew(loan) && <RenewButton loan={loan} title={book?.title} />}
          </div>
        </div>
      </div>
    </article>
  );
}
