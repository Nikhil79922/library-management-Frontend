"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CircleAlert } from "lucide-react";
import { useOnHide } from "@/app/(auth)/use-on-hide";
import { loansApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import type { BookLoan, BookResponse, FineSummary, Subscription } from "@/lib/api/types";
import { queryKeys, useMyFineSummary, useMyOpenLoans, useMySubscription } from "@/lib/hooks";
import { cn, daysUntil, dueLabel, formatDate, formatMoney, plural } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, FormError, Input, Textarea } from "@/components/ui/field";
import { TextLink } from "@/components/member/section";
import { loanStatus } from "@/components/library/status";
import { canRenew, RenewButton, shortDate } from "./loans";

/** Limits from the API: 5 to 50 days, 1000 characters of notes. */
const MIN_DAYS = 5;
const MAX_DAYS = 50;
const USUAL_DAYS = 14;
const MAX_NOTES = 1000;

interface Obstacle {
  /** What stands in the way, in a few words. */
  title: string;
  /** Why, and what happens once it's sorted. */
  text: string;
  /** The way through: the primary action here, or a quieter one when it's only a suggestion. */
  fix?: { href: string; label: string; quiet?: boolean };
  /** Something the member has to deal with, rather than a plain fact about the book. */
  alert?: boolean;
}

/** Fines block borrowing when the server says so; older servers only tell us whether any are unpaid. */
const finesBlock = (fines: FineSummary | undefined) => !!fines && (fines.borrowingBlocked ?? fines.pendingCount > 0);

/** Why this member can't borrow this book, or null. The server checks all of this again. */
function obstacle(
  book: BookResponse,
  sub: Subscription | null | undefined,
  loans: BookLoan[] | undefined,
  fines: FineSummary | undefined,
): Obstacle | null {
  if (!book.active) return { title: "No longer lent", text: "This book has been withdrawn from the catalogue." };

  if (book.availableCopies <= 0)
    return {
      title: "Every copy is out right now",
      text: "Check back when one is returned, or find another book in the same genre.",
      fix: { href: `/books?genreId=${book.genreId}`, label: `Browse ${book.genreName}`, quiet: true },
    };
  if (sub === null)
    return {
      title: "You need a membership to borrow",
      text: "Members borrow from the whole catalogue, a few books at a time. Choose a plan to start.",
      fix: { href: "/membership", label: "Choose a plan" },
    };
  if (sub && !sub.valid)
    return { title: "Your membership has ended", text: "Choose a plan to borrow again.", fix: { href: "/membership", label: "Choose a plan" } };

  const late = loans?.filter((l) => loanStatus(l) === "OVERDUE").length ?? 0;
  if (late > 0)
    return {
      title: late === 1 ? "Return your overdue book first" : `Return your ${late} overdue books first`,
      text: "You can borrow again once every late book is back.",
      fix: { href: "/loans", label: "See loans" },
      alert: true,
    };

  if (fines && finesBlock(fines))
    return {
      title: "Pay your fines to borrow",
      text: `You owe ${formatMoney(fines.totalPending)} in fines. You can borrow again as soon as they’re paid.`,
      fix: { href: "/fines", label: `Pay ${formatMoney(fines.totalPending)}` },
      alert: true,
    };

  if (sub && loans && loans.length >= sub.maxBooksAllowed)
    return {
      title: "You're at your plan's limit",
      text: `You have ${plural(loans.length, "book")} out, the most ${sub.planName} allows at a time. Return one to borrow this.`,
      fix: { href: "/loans", label: "See loans" },
      alert: true,
    };

  return null;
}

/**
 * The one thing to do on a book's page. Says what borrowing costs against the member's plan and when
 * the book would be due, or, when they can't borrow it, why not and how to put that right.
 */
export function Borrow({ book }: { book: BookResponse }) {
  const subscription = useMySubscription();
  const loans = useMyOpenLoans();
  const fines = useMyFineSummary();
  const [open, setOpen] = useState(false);
  useOnHide(() => setOpen(false));

  const mine = loans.data?.find((l) => l.bookId === book.id);
  if (mine) return <OnLoan loan={mine} title={book.title} renewable={canRenew(mine) && !finesBlock(fines.data)} />;

  const stop = obstacle(book, subscription.data, loans.data, fines.data);

  // Anything still unknown could change the answer, unless the book itself already settles it.
  if (!stop && (subscription.isPending || loans.isPending || fines.isPending)) {
    return (
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between" role="status" aria-label="Checking whether you can borrow this">
        <div className="w-full max-w-sm space-y-2.5">
          <div className="skeleton h-4 w-3/5 rounded" />
          <div className="skeleton h-3.5 w-full rounded" />
        </div>
        <div className="skeleton h-11 w-full rounded-md sm:w-40" />
      </div>
    );
  }

  if (stop) {
    return (
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
        <div className="flex min-w-0 gap-3">
          {stop.alert && <CircleAlert className="mt-0.5 size-5 shrink-0 text-warn" aria-hidden="true" />}
          <div className="min-w-0">
            <p className="text-[0.9375rem] font-semibold leading-6 text-ink">{stop.title}</p>
            <p className="mt-0.5 max-w-[52ch] text-sm leading-6 text-muted">{stop.text}</p>
          </div>
        </div>
        {stop.fix && (
          <ButtonLink href={stop.fix.href} size="lg" variant={stop.fix.quiet ? "secondary" : "primary"} className="w-full sm:w-auto">
            {stop.fix.label}
          </ButtonLink>
        )}
      </div>
    );
  }

  const sub = subscription.data;
  const max = Math.min(MAX_DAYS, Math.max(MIN_DAYS, sub?.maxDaysPerBook ?? MAX_DAYS));
  const out = loans.data?.length ?? 0;
  return (
    <>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
        <div className="min-w-0">
          <p className="text-[0.9375rem] font-semibold leading-6 text-ink">{sub ? `Included in your ${sub.planName} plan` : "Ready to borrow"}</p>
          <p className="mt-0.5 max-w-[52ch] text-sm leading-6 text-muted">
            {sub && (sub.maxBooksAllowed === 1 ? "Your plan lends one book at a time. " : `It would be book ${out + 1} of the ${sub.maxBooksAllowed} you can have at a time. `)}
            Keep it up to {plural(max, "day")}, until {shortDate(dueAfter(max))} at the latest.
          </p>
        </div>
        <Button size="lg" className="w-full sm:w-auto sm:min-w-40" onClick={() => setOpen(true)}>
          Borrow
        </Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Borrow this book" description={book.title}>
          <BorrowForm book={book} max={max} onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

/** The member already has it: the date it's due, set large like the stamp on a date-due slip. */
function OnLoan({ loan, title, renewable }: { loan: BookLoan; title: string; renewable: boolean }) {
  const late = loan.overdue || daysUntil(loan.dueDate) < 0;
  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between sm:gap-8">
      <div className="min-w-0">
        <p className="text-[0.9375rem] font-semibold leading-6 text-ink">You have this book</p>
        <p className={cn("mt-2 font-heading text-[2.25rem] font-semibold leading-none tracking-[-0.02em] tnum", late ? "text-danger" : "text-ink")}>
          <span className="sr-only">Due back </span>
          {shortDate(loan.dueDate)}
        </p>
        <p className={cn("mt-2 text-sm", late ? "font-medium text-danger" : "text-muted")}>
          {late ? `${dueLabel(loan.dueDate)}. Bring it back as soon as you can.` : dueLabel(loan.dueDate)}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        {renewable && <RenewButton loan={loan} title={title} size="md" />}
        <TextLink href="/loans">See your loans</TextLink>
      </div>
    </div>
  );
}

function dueAfter(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "long" });

function BorrowForm({ book, max, onDone }: { book: BookResponse; max: number; onDone: () => void }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const daysId = useId();
  const [typed, setTyped] = useState(String(Math.min(USUAL_DAYS, max)));
  const [notes, setNotes] = useState("");

  const days = Number(typed);
  const valid = Number.isInteger(days) && days >= MIN_DAYS && days <= max;
  // The slider and date hold still while a number is half-typed.
  const shown = Math.min(max, Math.max(MIN_DAYS, Math.round(days) || MIN_DAYS));
  const due = dueAfter(shown);

  const borrow = useMutation({
    mutationFn: () => loansApi.checkOut({ bookId: book.id, type: "CHECKOUT", requestedDurationDays: days, notes: notes.trim() || undefined }),
    onSuccess: (loan) => {
      for (const queryKey of [queryKeys.books, queryKeys.loans, queryKeys.stats]) void queryClient.invalidateQueries({ queryKey });
      onDone();
      toast.success(`Borrowed “${book.title}”`, {
        description: `It’s due back on ${formatDate(loan.dueDate)}.`,
        action: { label: "See loans", onClick: () => router.push("/loans") },
      });
    },
    onError: () => {
      // The refusal means something here is out of date: the copies, the plan, the fines.
      for (const queryKey of [queryKeys.books, queryKeys.loans, queryKeys.fines, queryKeys.subscriptions]) void queryClient.invalidateQueries({ queryKey });
    },
  });

  return (
    <form
      noValidate
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && !borrow.isPending) borrow.mutate();
      }}
    >
      <div aria-live="polite" className="rounded-xl border border-rule bg-sunk/60 px-5 py-4">
        <p className="text-[0.8125rem] font-medium text-muted">Due back</p>
        <p className="mt-1.5 font-heading text-[2.5rem] font-semibold leading-none tracking-[-0.02em] text-ink tnum">{shortDate(due)}</p>
        <p className="mt-2 text-sm text-muted">
          {weekday.format(new Date(due))}, in {plural(shown, "day")}
        </p>
      </div>

      <div>
        <label htmlFor={daysId} className="text-sm font-medium text-ink-soft">
          Days to keep it
        </label>
        <div className="mt-2 flex items-center gap-5">
          <input
            type="range"
            aria-label="Days to keep it"
            min={MIN_DAYS}
            max={max}
            value={shown}
            disabled={max === MIN_DAYS}
            onChange={(e) => setTyped(e.target.value)}
            className="h-11 min-w-0 flex-1 cursor-pointer accent-accent"
          />
          <Input
            id={daysId}
            type="number"
            inputMode="numeric"
            min={MIN_DAYS}
            max={max}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            aria-invalid={!valid || undefined}
            aria-describedby={`${daysId}-hint`}
            className="w-20 text-center tnum"
          />
        </div>
        <p id={`${daysId}-hint`} className={valid ? "mt-1 text-sm text-muted" : "mt-1 text-sm text-danger"}>
          {max === MIN_DAYS ? `Your plan lends books for ${MIN_DAYS} days.` : `From ${MIN_DAYS} to ${max} days on your plan.`}
        </p>
      </div>

      <Field label="Notes for the library" optional>
        <Textarea value={notes} maxLength={MAX_NOTES} onChange={(e) => setNotes(e.target.value)} className="min-h-20" />
      </Field>

      {borrow.error && <FormError message={errorMessage(borrow.error)} />}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" disabled={borrow.isPending} onClick={onDone}>
          Not now
        </Button>
        <Button type="submit" disabled={!valid} loading={borrow.isPending}>
          Borrow
        </Button>
      </div>
    </form>
  );
}
