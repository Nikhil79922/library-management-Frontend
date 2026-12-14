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
import { Badge, type Tone } from "@/components/ui/misc";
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

/** The same judgement as dueTone, for a badge. */
function dueBadge(loan: Pick<BookLoan, "overdue" | "dueDate">): Tone {
  if (loan.overdue) return "danger";
  return daysUntil(loan.dueDate) <= 3 ? "warn" : "neutral";
}

export const canRenew = (loan: BookLoan) =>
  loan.status === "CHECKED_OUT" && !loan.overdue && loan.renewalCount < loan.maxRenewalCount;

/** The cover behind a loan, or a placeholder of the same size until the book's record arrives. */
export function LoanCover({ book, interactive, className }: { book: BookResponse | undefined; interactive?: boolean; className?: string }) {
  if (!book) return <div className={cn("skeleton aspect-[2/3] w-full rounded-sm", className)} />;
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
  className,
}: {
  loan: BookLoan;
  title: string | undefined;
  size?: "sm" | "md";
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
      variant="secondary"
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

/** How much of the loan has gone by, as a progress bar. */
function LoanSpan({ loan }: { loan: BookLoan }) {
  const total = new Date(loan.dueDate).getTime() - new Date(loan.checkoutDate).getTime();
  const days = Math.max(1, Math.round(total / 86_400_000));
  const gone = loan.overdue ? 1 : Math.min(1, Math.max(0.03, (days - daysUntil(loan.dueDate)) / days));
  const fill = loan.overdue ? "bg-danger" : daysUntil(loan.dueDate) <= 3 ? "bg-warn" : "bg-accent";
  return (
    <div aria-hidden="true" className="relative h-1.5 w-full overflow-hidden rounded-full bg-sunk">
      <div className="absolute inset-y-0 left-0" style={{ width: `${gone * 100}%` }}>
        <div className={cn("h-full origin-left animate-rule-in rounded-full [animation-delay:250ms]", fill)} />
      </div>
    </div>
  );
}

/** A book that's out right now: its cover, the date it's due back, and how far into the loan it is. */
export function OpenLoan({ loan, book, large, index = 0 }: { loan: BookLoan; book: BookResponse | undefined; large?: boolean; index?: number }) {
  return (
    <article className="flex gap-4 rounded-lg border border-rule bg-surface p-4 shadow-card sm:gap-5 sm:p-5">
      <Link
        href={`/books/${loan.bookId}`}
        aria-hidden="true"
        tabIndex={-1}
        className={cn("group block shrink-0 animate-cover-in self-start", large ? "w-24 sm:w-32" : "w-20 sm:w-24")}
        style={{ animationDelay: `${100 + index * 90}ms` }}
      >
        <CoverSource bookId={loan.bookId}>
          <LoanCover book={book} interactive />
        </CoverSource>
      </Link>

      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="text-[0.9375rem] font-semibold leading-snug text-ink wrap-break-word">
          <Link href={`/books/${loan.bookId}`} className="tap inline-block transition-colors hover:text-accent">
            {book?.title ?? `Book ${loan.bookId}`}
          </Link>
        </h3>
        {book && <p className="mt-0.5 text-[0.8125rem] text-muted wrap-break-word">{book.author}</p>}

        <div className="mt-4">
          <p className="text-[0.8125rem] text-muted">Due back</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <p className="text-2xl font-semibold leading-8 tracking-tight text-ink tnum">
              <span className="line-mask" style={{ "--i": 1 + index } as React.CSSProperties}>
                {/* Keyed by the date, so a renewal rolls the new one in. */}
                <span key={loan.dueDate}>{shortDate(loan.dueDate)}</span>
              </span>
            </p>
            <Badge tone={dueBadge(loan)}>{dueLabel(loan.dueDate)}</Badge>
          </div>
        </div>

        <div className="mt-auto pt-4">
          <LoanSpan loan={loan} />
          <div className="mt-3 flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p className={cn("text-[0.8125rem]", loan.overdue ? "text-danger" : "text-muted")}>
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
