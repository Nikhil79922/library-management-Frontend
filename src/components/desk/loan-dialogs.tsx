"use client";

import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { useOnHide } from "@/app/(auth)/use-on-hide";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, FormError, Input, Textarea } from "@/components/ui/field";
import { errorMessage } from "@/lib/api/client";
import { loansApi } from "@/lib/api/endpoints";
import type { BookLoan, BookResponse, ReturnLoanRequest } from "@/lib/api/types";
import { applyFieldErrors } from "@/lib/hooks";
import { queryKeys } from "@/lib/query-config";
import { cn, formatMoney, plural } from "@/lib/utils";
import { MAX_FINE_REASON, MAX_NOTES, chargeProblem, lateFine } from "./money";

export type LoanAction = { kind: "checkIn" | "lost"; loan: BookLoan; book: BookResponse | undefined };

export function invalidateAfterLoanChange(queryClient: QueryClient) {
  for (const queryKey of [queryKeys.loans, queryKeys.fines, queryKeys.books, queryKeys.stats]) {
    void queryClient.invalidateQueries({ queryKey });
  }
}

/** Check in and Report lost for whichever loan row asked. */
export function useLoanActions() {
  const [action, setAction] = useState<LoanAction | null>(null);
  const close = () => setAction(null);
  useOnHide(close);

  const dialog = (
    <Dialog open={action !== null} onOpenChange={(o) => !o && close()}>
      {action && (
        <DialogContent
          title={action.kind === "checkIn" ? "Check in" : "Report lost"}
          description={action.book ? `${action.book.title} by ${action.book.author}` : `Loan ${action.loan.id}`}
        >
          {action.kind === "checkIn" ? (
            <CheckInForm loan={action.loan} book={action.book} onDone={close} />
          ) : (
            <ReportLostForm loan={action.loan} book={action.book} onDone={close} />
          )}
        </DialogContent>
      )}
    </Dialog>
  );
  return { ask: setAction, dialog };
}

/** New notes are appended to the loan's existing ones under a "[Return]" label, all within 1,000 characters. */
function notesRoom(loan: BookLoan, label: string) {
  const existing = loan.notes?.length ? loan.notes.length + 1 : 0;
  return Math.max(0, MAX_NOTES - existing - `[${label}] `.length);
}

function notesProblem(notes: string, room: number) {
  const length = notes.trim().length;
  return length > room ? `That’s ${plural(length - room, "character")} too long. There’s room for ${room}.` : null;
}

function LateNotice({ loan }: { loan: BookLoan }) {
  const late = lateFine(loan.dueDate);
  if (!late) return null;
  return (
    <p className="border-l-2 border-danger pl-3.5 text-sm leading-relaxed text-ink-soft">
      This book is overdue, so a late fine of <strong className="font-medium text-ink tnum">{formatMoney(late.amount)}</strong> is added
      automatically. That’s ₹5 for each day started ({plural(late.days, "day")} so far), up to ₹500.
    </p>
  );
}

function FormButtons({ onCancel, label, pending, tone = "primary" }: { onCancel: () => void; label: string; pending: boolean; tone?: "primary" | "danger" }) {
  return (
    <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
      <Button variant="secondary" onClick={onCancel}>
        Cancel
      </Button>
      <Button type="submit" variant={tone} loading={pending}>
        {label}
      </Button>
    </div>
  );
}

function checkInSchema(room: number) {
  return z
    .object({ condition: z.enum(["GOOD", "DAMAGED"]), damageFine: z.string(), notes: z.string() })
    .superRefine((v, ctx) => {
      const damaged = v.condition === "DAMAGED";
      const charge = damaged ? chargeProblem(v.damageFine, "Damage charge") : null;
      if (charge) ctx.addIssue({ code: "custom", path: ["damageFine"], message: charge });
      const notes = notesProblem(v.notes, damaged ? Math.min(room, MAX_FINE_REASON) : room);
      if (notes) ctx.addIssue({ code: "custom", path: ["notes"], message: notes });
    });
}
type CheckInValues = z.infer<ReturnType<typeof checkInSchema>>;

const CONDITIONS = [
  { value: "GOOD", label: "Good", hint: "The copy goes back on the shelf." },
  { value: "DAMAGED", label: "Damaged", hint: "The copy stays out of stock and the member is charged." },
] as const;

function CheckInForm({ loan, book, onDone }: { loan: BookLoan; book: BookResponse | undefined; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [schema] = useState(() => checkInSchema(notesRoom(loan, "Return")));
  const { register, handleSubmit, formState, setError, control } = useForm<CheckInValues>({
    resolver: zodResolver(schema),
    defaultValues: { condition: "GOOD", damageFine: "", notes: "" },
  });
  const condition = useWatch({ control, name: "condition" });

  const save = useMutation({
    mutationFn: (v: CheckInValues) => {
      const body: ReturnLoanRequest = { condition: v.condition, notes: v.notes.trim() || undefined };
      // The API rejects a damage charge on a good return, so it is only ever sent with a damaged one.
      if (v.condition === "DAMAGED") body.damageFine = Number(v.damageFine);
      return loansApi.checkIn(loan.id, body);
    },
    onSuccess: () => {
      invalidateAfterLoanChange(queryClient);
      toast.success("Checked in", { description: book?.title });
      onDone();
    },
    onError: (err) => {
      applyFieldErrors(err, setError, ["condition", "damageFine", "notes"]);
    },
  });
  const shownOnField = Object.keys(formState.errors).length > 0;

  return (
    <form noValidate className="space-y-6" onSubmit={handleSubmit((v) => save.mutate(v))}>
      <FormError message={save.error && !shownOnField ? errorMessage(save.error) : null} />
      <LateNotice loan={loan} />

      <fieldset>
        <legend className="text-sm font-medium text-ink-soft">Condition</legend>
        <div className="mt-1.5 divide-y divide-rule border-y border-rule">
          {CONDITIONS.map((c) => (
            <label key={c.value} className="flex min-h-11 cursor-pointer items-start gap-3 py-3">
              <input type="radio" value={c.value} className="mt-1 size-4 shrink-0 accent-accent" {...register("condition")} />
              <span>
                <span className={cn("block", condition === c.value ? "text-ink" : "text-ink-soft")}>{c.label}</span>
                <span className="block text-sm text-muted">{c.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {condition === "DAMAGED" && (
        <Field
          label="Damage charge (₹)"
          error={formState.errors.damageFine?.message}
          hint={book ? `Added to the member’s fines. The book’s price is ${formatMoney(Number(book.price))}.` : "Added to the member’s fines."}
        >
          <Input inputMode="decimal" autoComplete="off" autoFocus className="tnum" {...register("damageFine")} />
        </Field>
      )}

      <Field
        label="Notes"
        optional
        error={formState.errors.notes?.message}
        hint={condition === "DAMAGED" ? "Members see these as the reason for the fine. Up to 500 characters." : undefined}
      >
        <Textarea rows={3} className="min-h-20" {...register("notes")} />
      </Field>

      <FormButtons onCancel={onDone} label="Check in" pending={save.isPending} />
    </form>
  );
}

function reportLostSchema(room: number) {
  return z.object({ replacementCharge: z.string(), notes: z.string() }).superRefine((v, ctx) => {
    const charge = chargeProblem(v.replacementCharge, "Replacement charge");
    if (charge) ctx.addIssue({ code: "custom", path: ["replacementCharge"], message: charge });
    const notes = notesProblem(v.notes, Math.min(room, MAX_FINE_REASON));
    if (notes) ctx.addIssue({ code: "custom", path: ["notes"], message: notes });
  });
}
type ReportLostValues = z.infer<ReturnType<typeof reportLostSchema>>;

function ReportLostForm({ loan, book, onDone }: { loan: BookLoan; book: BookResponse | undefined; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [schema] = useState(() => reportLostSchema(notesRoom(loan, "Lost")));
  const { register, handleSubmit, formState, setError } = useForm<ReportLostValues>({
    resolver: zodResolver(schema),
    defaultValues: { replacementCharge: book ? String(book.price) : "", notes: "" },
  });

  const save = useMutation({
    mutationFn: (v: ReportLostValues) =>
      loansApi.markLost(loan.id, { replacementCharge: Number(v.replacementCharge), notes: v.notes.trim() || undefined }),
    onSuccess: () => {
      invalidateAfterLoanChange(queryClient);
      toast.success("Reported lost", { description: book?.title });
      onDone();
    },
    onError: (err) => {
      applyFieldErrors(err, setError, ["replacementCharge", "notes"]);
    },
  });
  const shownOnField = Object.keys(formState.errors).length > 0;

  return (
    <form noValidate className="space-y-6" onSubmit={handleSubmit((v) => save.mutate(v))}>
      <FormError message={save.error && !shownOnField ? errorMessage(save.error) : null} />
      <p className="text-sm leading-relaxed text-ink-soft">
        The loan closes, the copy stays out of stock, and the member can’t borrow or renew until the fine is settled. This can’t be undone.
      </p>
      <LateNotice loan={loan} />
      <Field
        label="Replacement charge (₹)"
        error={formState.errors.replacementCharge?.message}
        hint={book ? "Starts at the book’s price. Change it if a replacement costs more or less." : "Added to the member’s fines."}
      >
        <Input inputMode="decimal" autoComplete="off" autoFocus className="tnum" {...register("replacementCharge")} />
      </Field>
      <Field label="Notes" optional error={formState.errors.notes?.message} hint="Members see these as the reason for the fine. Up to 500 characters.">
        <Textarea rows={3} className="min-h-20" {...register("notes")} />
      </Field>
      <FormButtons onCancel={onDone} label="Report lost" pending={save.isPending} tone="danger" />
    </form>
  );
}
