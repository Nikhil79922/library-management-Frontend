"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { useOnHide } from "@/app/(auth)/use-on-hide";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, FormError, Input, Textarea } from "@/components/ui/field";
import { errorMessage } from "@/lib/api/client";
import { booksApi, loansApi } from "@/lib/api/endpoints";
import type { BookResponse, BookSearchParams } from "@/lib/api/types";
import { applyFieldErrors, useDebounced } from "@/lib/hooks";
import { queryKeys } from "@/lib/query-config";
import { cn, formatDate } from "@/lib/utils";
import { invalidateAfterLoanChange } from "./loan-dialogs";
import { dueAfter, notesSchema } from "./money";

export function CheckoutDialog({
  open,
  onOpenChange,
  userId,
  name,
  warning,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: number;
  name: string;
  /** Something already known that will make the library refuse, e.g. unpaid fines. The server still decides. */
  warning?: string | null;
}) {
  useOnHide(() => onOpenChange(false));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Check out a book" description={`For ${name}`}>
        <CheckoutForm userId={userId} warning={warning} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

const schema = z.object({
  days: z
    .number({ error: "Enter a number of days" })
    .int("Use whole days")
    .min(5, "A loan lasts at least 5 days")
    .max(50, "A loan lasts at most 50 days"),
  notes: notesSchema,
});
type Values = z.infer<typeof schema>;

function CheckoutForm({ userId, warning, onDone }: { userId: number; warning?: string | null; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [book, setBook] = useState<BookResponse | null>(null);
  const [needsBook, setNeedsBook] = useState(false);
  const { register, handleSubmit, formState, setError, control } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { days: 14, notes: "" },
  });
  const days = useWatch({ control, name: "days" });
  const validDays = Number.isInteger(days) && days >= 5 && days <= 50;

  const save = useMutation({
    mutationFn: ({ book, days, notes }: Values & { book: BookResponse }) =>
      loansApi.checkOutFor(userId, { bookId: book.id, type: "CHECKOUT", requestedDurationDays: days, notes: notes || undefined }),
    onSuccess: (loan, v) => {
      invalidateAfterLoanChange(queryClient);
      toast.success("Checked out", { description: `${v.book.title}, due ${formatDate(loan.dueDate)}` });
      onDone();
    },
    onError: (err) => {
      applyFieldErrors(err, setError, ["days", "notes"], { requestedDurationDays: "days" });
    },
  });
  const shownOnField = Object.keys(formState.errors).length > 0;

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        setNeedsBook(book === null);
        void handleSubmit((v) => book && save.mutate({ ...v, book }))(e);
      }}
    >
      <FormError message={save.error && !shownOnField ? errorMessage(save.error) : null} />
      {warning && !save.error && <p className="rounded-md border border-warn/25 bg-warn-soft px-3.5 py-2.5 text-sm leading-6 text-ink-soft">{warning}</p>}

      {book ? (
        <div>
          <p className="text-[0.8125rem] font-medium text-ink-soft">Book</p>
          <div className="mt-1.5 flex items-center justify-between gap-4 rounded-lg border border-rule bg-sunk/60 px-3.5 py-2.5">
            <div className="min-w-0 text-sm">
              <p className="font-medium text-ink wrap-break-word">{book.title}</p>
              <p className="truncate text-[0.8125rem] text-muted">{book.author}</p>
            </div>
            <Button
              size="sm"
              variant="secondary"
              className="shrink-0"
              onClick={() => {
                setBook(null);
                save.reset();
              }}
            >
              Change
            </Button>
          </div>
        </div>
      ) : (
        <BookPicker
          error={needsBook ? "Choose a book" : undefined}
          onPick={(b) => {
            setBook(b);
            setNeedsBook(false);
          }}
        />
      )}

      <Field
        label="Days"
        error={formState.errors.days?.message}
        hint={validDays ? `From 5 to 50. Due back ${formatDate(dueAfter(days))}.` : "From 5 to 50."}
      >
        <Input type="number" min={5} max={50} inputMode="numeric" className="tnum" {...register("days", { valueAsNumber: true })} />
      </Field>
      <Field label="Notes" optional error={formState.errors.notes?.message}>
        <Textarea rows={2} className="min-h-20" {...register("notes")} />
      </Field>
      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={save.isPending}>
          Check out
        </Button>
      </div>
    </form>
  );
}

function BookPicker({ onPick, error }: { onPick: (book: BookResponse) => void; error?: string }) {
  const [term, setTerm] = useState("");
  const searchTerm = useDebounced(term.trim(), 300);
  const search: BookSearchParams = { searchTerm: searchTerm || undefined, active: true, page: 0, size: 8, sort: "title,asc" };
  const result = useQuery({
    queryKey: queryKeys.bookSearch(search),
    queryFn: ({ signal }) => booksApi.search(search, signal),
    placeholderData: keepPreviousData,
  });

  return (
    <div>
      <Field label="Book" error={error}>
        <Input
          type="search"
          autoFocus
          autoComplete="off"
          placeholder="Title, author or ISBN"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          // Enter belongs to the search here, not to the form around it.
          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
        />
      </Field>
      <div
        aria-live="polite"
        className={cn("mt-2 max-h-56 overflow-y-auto overscroll-contain rounded-lg border border-rule transition-opacity", result.isPlaceholderData && "opacity-50")}
      >
        {result.isPending ? (
          <div className="space-y-2 p-2" role="status" aria-label="Loading books">
            <div className="skeleton h-10 rounded" />
            <div className="skeleton h-10 rounded" />
            <div className="skeleton h-10 rounded" />
          </div>
        ) : result.isError ? (
          <p className="px-3 py-3 text-sm text-danger">{errorMessage(result.error)}</p>
        ) : result.data.content.length === 0 ? (
          <p className="px-3 py-3 text-sm text-muted">No books match “{searchTerm}”.</p>
        ) : (
          <ul className="divide-y divide-rule">
            {result.data.content.map((b) => {
              const out = b.availableCopies <= 0;
              return (
                <li key={b.id}>
                  <button
                    type="button"
                    disabled={out}
                    onClick={() => onPick(b)}
                    className="flex min-h-11 w-full items-center justify-between gap-4 px-3 py-2 text-left text-sm transition-colors hover:bg-sunk focus-visible:-outline-offset-2 disabled:opacity-50 disabled:hover:bg-transparent"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-ink">{b.title}</span>
                      <span className="block truncate text-[0.8125rem] text-muted">{b.author}</span>
                    </span>
                    <span className={cn("shrink-0 text-[0.8125rem] tnum", out ? "text-danger" : "text-muted")}>{out ? "All out" : `${b.availableCopies} in`}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
