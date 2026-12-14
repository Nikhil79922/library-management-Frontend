"use client";

import { useState } from "react";
import { useForm, useWatch, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useIsMutating, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { useOnHide } from "@/app/(auth)/use-on-hide";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, FormError, Input, Switch, Textarea } from "@/components/ui/field";
import { chargeProblem, moneyKept, payingOnline } from "@/lib/amounts";
import { errorMessage } from "@/lib/api/client";
import { finesApi, loansApi } from "@/lib/api/endpoints";
import type { BookCondition, BookLoan, BookResponse, ReturnLoanRequest } from "@/lib/api/types";
import { applyFieldErrors, useFinePolicy } from "@/lib/hooks";
import { queryKeys } from "@/lib/query-config";
import { cn, dueLabel, formatDate, formatMoney, plural } from "@/lib/utils";
import { MAX_FINE_REASON, MAX_NOTES } from "./money";

const TITLE = { checkIn: "Check in", lost: "Report lost", found: "Mark found" } as const;

export type LoanAction = { kind: keyof typeof TITLE; loan: BookLoan; book: BookResponse | undefined };

export function invalidateAfterLoanChange(queryClient: QueryClient) {
  for (const queryKey of [queryKeys.loans, queryKeys.fines, queryKeys.books, queryKeys.stats]) {
    void queryClient.invalidateQueries({ queryKey });
  }
}

const SAVING = ["loan-action"];

/** Check in, Report lost and Mark found for whichever loan row asked. */
export function useLoanActions() {
  const [action, setAction] = useState<LoanAction | null>(null);
  const close = () => setAction(null);
  useOnHide(close);
  // Closed while saving, a refusal would never be seen.
  const saving = useIsMutating({ mutationKey: SAVING }) > 0;

  const dialog = (
    <Dialog open={action !== null} onOpenChange={(o) => !o && !saving && close()}>
      {action && (
        <DialogContent
          title={TITLE[action.kind]}
          description={action.book ? `${action.book.title} by ${action.book.author}` : `Loan ${action.loan.id}`}
        >
          {action.kind === "checkIn" ? (
            <CheckInForm loan={action.loan} book={action.book} onDone={close} />
          ) : action.kind === "lost" ? (
            <ReportLostForm loan={action.loan} book={action.book} onDone={close} />
          ) : (
            <FoundForm loan={action.loan} book={action.book} onDone={close} />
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

export type Figure = { label: string; value: React.ReactNode; strong?: boolean; tone?: "danger" };

/** The figures a dialog is about: label and value rows, values lined up on the right, a total last. */
export function Figures({ rows, className }: { rows: Array<Figure | false | null | undefined>; className?: string }) {
  const shown = rows.filter((r): r is Figure => !!r);
  if (shown.length === 0) return null;
  return (
    <dl className={cn("rounded-lg border border-rule bg-sunk/60 px-3.5 py-1 text-sm", className)}>
      {shown.map((r) => (
        <div key={r.label} className={cn("flex items-baseline justify-between gap-4 py-1.5", r.strong && "border-t border-rule pt-2")}>
          <dt className={r.strong ? "font-medium text-ink" : "text-muted"}>{r.label}</dt>
          <dd className={cn("text-right tnum", r.strong ? "font-semibold text-ink" : "text-ink-soft", r.tone === "danger" && "text-danger")}>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** When the book was due and, while it's out, how late it is and what that costs so far. `total` makes the fine the last, bold line. */
function loanFigures(loan: BookLoan, total: boolean): Figure[] {
  const late = loan.overdue || loan.estimatedFine > 0;
  return [
    { label: "Checked out", value: formatDate(loan.checkoutDate) },
    {
      label: "Due",
      value: (
        <>
          {formatDate(loan.dueDate)}
          <span className={cn("ml-2 text-[0.8125rem]", late ? "text-danger" : "text-muted")}>{dueLabel(loan.dueDate)}</span>
        </>
      ),
    },
    ...(loan.estimatedFine > 0 ? [{ label: "Late fine", value: formatMoney(loan.estimatedFine), strong: total, tone: "danger" as const }] : []),
  ];
}

const notice = "rounded-md border px-3.5 py-2.5 text-sm leading-6 text-ink-soft";

function LateNotice({ loan }: { loan: BookLoan }) {
  const policy = useFinePolicy();
  if (!(loan.estimatedFine > 0)) return null;
  return (
    <p className={cn(notice, "border-danger/25 bg-danger-soft")}>
      This book is overdue, so a late fine of <strong className="font-medium text-ink tnum">{formatMoney(loan.estimatedFine)}</strong> is added
      automatically. That’s {formatMoney(policy.finePerDay)} for each day started, up to {formatMoney(policy.maxOverdueFine)}.
    </p>
  );
}

function FormButtons({
  onCancel,
  label,
  pending,
  disabled,
  tone = "primary",
}: {
  onCancel: () => void;
  label: string;
  pending: boolean;
  disabled?: boolean;
  tone?: "primary" | "danger";
}) {
  return (
    <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
      <Button variant="secondary" onClick={onCancel} disabled={pending}>
        Cancel
      </Button>
      <Button type="submit" variant={tone} loading={pending} disabled={disabled}>
        {label}
      </Button>
    </div>
  );
}

function conditionSchema(room: number) {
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
type ConditionValues = z.infer<ReturnType<typeof conditionSchema>>;

/** A book in hand, good or damaged: the form behind Check in and Mark found. */
function useConditionForm(loan: BookLoan, label: "Return" | "Found") {
  const [schema] = useState(() => conditionSchema(notesRoom(loan, label)));
  return useForm<ConditionValues>({ resolver: zodResolver(schema), defaultValues: { condition: "GOOD", damageFine: "", notes: "" } });
}

/** The API rejects a damage charge on a good book, so it is only ever sent with a damaged one. */
function conditionBody(v: ConditionValues): ReturnLoanRequest {
  const body: ReturnLoanRequest = { condition: v.condition, notes: v.notes.trim() || undefined };
  if (v.condition === "DAMAGED") body.damageFine = Number(v.damageFine);
  return body;
}

function ConditionFields({
  form: { register, control, formState },
  book,
  hints,
}: {
  form: UseFormReturn<ConditionValues>;
  book: BookResponse | undefined;
  hints: Record<BookCondition, string>;
}) {
  const condition = useWatch({ control, name: "condition" });
  return (
    <>
      <fieldset>
        <legend className="text-[0.8125rem] font-medium text-ink-soft">Condition</legend>
        <div className="mt-1.5 divide-y divide-rule overflow-hidden rounded-lg border border-rule">
          {(["GOOD", "DAMAGED"] as const).map((value) => (
            <label
              key={value}
              className={cn("flex min-h-11 cursor-pointer items-start gap-3 px-3.5 py-2.5 transition-colors", condition === value ? "bg-accent-soft/50" : "hover:bg-sunk/60")}
            >
              <input type="radio" value={value} className="mt-0.5 size-4 shrink-0 accent-accent" {...register("condition")} />
              <span className="text-sm">
                <span className={cn("block font-medium", condition === value ? "text-ink" : "text-ink-soft")}>{value === "GOOD" ? "Good" : "Damaged"}</span>
                <span className="block text-[0.8125rem] text-muted">{hints[value]}</span>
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
    </>
  );
}

function CheckInForm({ loan, book, onDone }: { loan: BookLoan; book: BookResponse | undefined; onDone: () => void }) {
  const queryClient = useQueryClient();
  const form = useConditionForm(loan, "Return");

  const save = useMutation({
    mutationKey: SAVING,
    mutationFn: (v: ConditionValues) => loansApi.checkIn(loan.id, conditionBody(v)),
    onSuccess: () => {
      invalidateAfterLoanChange(queryClient);
      toast.success("Checked in", { description: book?.title });
      onDone();
    },
    onError: (err) => {
      applyFieldErrors(err, form.setError, ["condition", "damageFine", "notes"]);
    },
  });
  const shownOnField = Object.keys(form.formState.errors).length > 0;

  return (
    <form noValidate className="space-y-5" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
      <FormError message={save.error && !shownOnField ? errorMessage(save.error) : null} />
      <Figures rows={loanFigures(loan, true)} />
      <LateNotice loan={loan} />
      <ConditionFields
        form={form}
        book={book}
        hints={{ GOOD: "The copy goes back on the shelf.", DAMAGED: "The copy comes off the book’s total, and the member is charged." }}
      />
      <FormButtons onCancel={onDone} label="Check in" pending={save.isPending} />
    </form>
  );
}

/** A lost book turned up. What's unpaid of the replacement charge is always waived; what was paid can be given back. */
function FoundForm({ loan, book, onDone }: { loan: BookLoan; book: BookResponse | undefined; onDone: () => void }) {
  const queryClient = useQueryClient();
  const form = useConditionForm(loan, "Found");
  const fines = useQuery({ queryKey: [...queryKeys.fines, "loan", loan.id], queryFn: () => finesApi.forLoan(loan.id) });
  const charge = fines.data?.find((f) => f.type === "LOST");
  const owed = charge?.outstandingAmount ?? 0;
  const paid = charge ? moneyKept(charge) : 0;
  const late = fines.data?.some((f) => f.type === "OVERDUE" && f.status === "PENDING") ?? false;
  const payingNow = charge ? payingOnline(charge) : false;
  const [refund, setRefund] = useState(true);

  const save = useMutation({
    mutationKey: SAVING,
    mutationFn: (v: ConditionValues) => loansApi.markFound(loan.id, { ...conditionBody(v), refundReplacement: paid > 0 && refund }),
    onSuccess: () => {
      invalidateAfterLoanChange(queryClient);
      void queryClient.invalidateQueries({ queryKey: queryKeys.payments });
      toast.success("Marked found", { description: book?.title });
      onDone();
    },
    onError: (err) => {
      applyFieldErrors(err, form.setError, ["condition", "damageFine", "notes"]);
    },
  });
  const shownOnField = Object.keys(form.formState.errors).length > 0;

  return (
    <form noValidate className="space-y-5" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
      <FormError message={save.error && !shownOnField ? errorMessage(save.error) : null} />
      {charge && (
        <Figures
          rows={[
            { label: "Replacement charge", value: formatMoney(charge.amount) },
            paid > 0 && { label: "Paid towards it", value: formatMoney(paid) },
            { label: "Still owed", value: formatMoney(owed), strong: true },
          ]}
        />
      )}
      {fines.isError && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-danger">What they were charged couldn’t load. {errorMessage(fines.error)}</p>
          <Button size="sm" variant="secondary" onClick={() => void fines.refetch()}>
            Try again
          </Button>
        </div>
      )}
      {payingNow && (
        <p className={cn(notice, "border-warn/25 bg-warn-soft")}>
          They’re paying the replacement charge online. Mark the book found once that payment finishes or runs out.
        </p>
      )}
      {!payingNow && (owed > 0 || late) && (
        <p className="text-sm leading-6 text-ink-soft">
          {owed > 0 && `The ${formatMoney(owed)} they owe for a replacement is waived. `}
          {late && "The fine for keeping it past its due date stays."}
        </p>
      )}
      <ConditionFields
        form={form}
        book={book}
        hints={{ GOOD: "The copy goes back on the shelf.", DAMAGED: "The copy stays out of stock, and the member is charged." }}
      />
      {paid > 0 && (
        <Switch
          checked={refund}
          onChange={setRefund}
          label={`Give back the ${formatMoney(paid)} they paid for a replacement`}
          description="Money paid online goes back the way it came. Hand back money paid at the desk yourself."
        />
      )}
      {/* Until the fines are in, there's no saying whether there's money to give back. */}
      <FormButtons onCancel={onDone} label="Mark found" pending={save.isPending || fines.isPending} disabled={!fines.isSuccess || payingNow} />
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
    mutationKey: SAVING,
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
    <form noValidate className="space-y-5" onSubmit={handleSubmit((v) => save.mutate(v))}>
      <FormError message={save.error && !shownOnField ? errorMessage(save.error) : null} />
      <Figures rows={[...loanFigures(loan, false), book && { label: "Book price", value: formatMoney(Number(book.price)) }]} />
      <p className="text-sm leading-6 text-ink-soft">
        The loan closes, the copy comes off the book’s total, and the member can’t borrow or renew until the fine is settled. If the book turns
        up later, mark it found.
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
