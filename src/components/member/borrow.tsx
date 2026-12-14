"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useOnHide } from "@/app/(auth)/use-on-hide";
import { loansApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import type { BookLoan, BookResponse, Subscription } from "@/lib/api/types";
import { queryKeys, useMyFineSummary, useMyOpenLoans, useMySubscription } from "@/lib/hooks";
import { dueLabel, formatDate, formatMoney, plural } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, FormError, Input, Textarea } from "@/components/ui/field";
import { loanStatus } from "@/components/library/status";
import { shortDate } from "./loans";

/** Limits from the API: 5 to 50 days, 1000 characters of notes. */
const MIN_DAYS = 5;
const MAX_DAYS = 50;
const USUAL_DAYS = 14;
const MAX_NOTES = 1000;

interface Obstacle {
  text: string;
  fix?: { href: string; label: string };
}

/** Why this member can't borrow this book, or null. The server checks all of this again. */
function obstacle(
  book: BookResponse,
  sub: Subscription | null | undefined,
  loans: BookLoan[] | undefined,
  fines: { pendingCount: number; totalPending: number } | undefined,
): Obstacle | null {
  if (!book.active) return { text: "This book has been withdrawn from the catalogue." };

  const mine = loans?.find((l) => l.bookId === book.id);
  if (mine) return { text: `You have this book. ${dueLabel(mine.dueDate)}, on ${formatDate(mine.dueDate)}.`, fix: { href: "/loans", label: "See loans" } };

  if (book.availableCopies <= 0) return { text: "Every copy is out. Check back when one is returned." };
  if (sub === null) return { text: "You need a membership to borrow.", fix: { href: "/membership", label: "Choose a plan" } };
  if (sub && !sub.valid) return { text: "Your membership has ended.", fix: { href: "/membership", label: "Choose a plan" } };

  const late = loans?.filter((l) => loanStatus(l) === "OVERDUE").length ?? 0;
  if (late > 0) return { text: `Return your ${late === 1 ? "overdue book" : `${late} overdue books`} before borrowing another.`, fix: { href: "/loans", label: "See loans" } };

  if (fines && fines.pendingCount > 0)
    return { text: `Pay the ${formatMoney(fines.totalPending)} you owe in fines before borrowing.`, fix: { href: "/fines", label: "Pay fines" } };

  if (sub && loans && loans.length >= sub.maxBooksAllowed)
    return { text: `You have ${plural(loans.length, "book")} out, the most ${sub.planName} allows at a time. Return one first.`, fix: { href: "/loans", label: "See loans" } };

  return null;
}

export function Borrow({ book }: { book: BookResponse }) {
  const subscription = useMySubscription();
  const loans = useMyOpenLoans();
  const fines = useMyFineSummary();
  const [open, setOpen] = useState(false);
  useOnHide(() => setOpen(false));

  const stop = obstacle(book, subscription.data, loans.data, fines.data);

  // Anything still unknown could change the answer, unless the book itself already settles it.
  if (!stop && (subscription.isPending || loans.isPending || fines.isPending)) {
    return <div className="skeleton h-11 w-full rounded-md sm:w-44" role="status" aria-label="Checking whether you can borrow this" />;
  }

  if (stop) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-lg border border-rule bg-sunk/60 px-4 py-3">
        <p className="max-w-[52ch] text-sm leading-6 text-ink-soft">{stop.text}</p>
        {stop.fix && (
          <ButtonLink href={stop.fix.href} className="w-full sm:w-auto">
            {stop.fix.label}
          </ButtonLink>
        )}
      </div>
    );
  }

  const max = Math.min(MAX_DAYS, Math.max(MIN_DAYS, subscription.data?.maxDaysPerBook ?? MAX_DAYS));
  return (
    <>
      <Button size="lg" className="w-full sm:w-auto sm:min-w-44" onClick={() => setOpen(true)}>
        Borrow
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Borrow this book" description={book.title}>
          <BorrowForm book={book} max={max} onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function dueAfter(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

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
      <div aria-live="polite">
        <p className="text-[0.8125rem] font-medium text-muted">Due back</p>
        <p className="mt-1 text-3xl font-semibold leading-9 tracking-tight text-ink tnum">{shortDate(dueAfter(shown))}</p>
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
