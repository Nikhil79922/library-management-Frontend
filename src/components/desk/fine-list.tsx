"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useIsMutating, useMutation, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { useOnHide } from "@/app/(auth)/use-on-hide";
import { FineHistory, hasHistory } from "@/components/library/fine-history";
import { FINE_TYPE, FineBadge } from "@/components/library/status";
import { Listing } from "@/components/library/listing";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, FormError, Input, Textarea } from "@/components/ui/field";
import { chargeProblem, payingOnline, refundable } from "@/lib/amounts";
import { errorMessage } from "@/lib/api/client";
import { finesApi } from "@/lib/api/endpoints";
import type { Fine, FineSettlementSource, FineStatus, PageResponse } from "@/lib/api/types";
import { applyFieldErrors, useFinePolicy } from "@/lib/hooks";
import { queryKeys } from "@/lib/query-config";
import { cn, formatDate, formatMoney } from "@/lib/utils";
import { MemberLink, useMembersById } from "./members";
import { MAX_FINE_REASON } from "./money";

export const FINE_TABS = [
  { value: "all", label: "All" },
  { value: "PENDING", label: "To pay" },
  { value: "PAID", label: "Paid" },
  { value: "WAIVED", label: "Waived" },
] as const satisfies ReadonlyArray<{ value: FineStatus | "all"; label: string }>;
export type FineTab = (typeof FINE_TABS)[number]["value"];
export const fineTabStatus = (tab: FineTab): FineStatus | undefined => (tab === "all" ? undefined : tab);

const SETTLED: Record<FineSettlementSource, string> = {
  ADMIN_DESK: "At the desk",
  ONLINE_PAYMENT: "Online",
  ADMIN_WAIVER: "By staff",
};

/** "At the desk on Dec 3, 2026, Ada Admin" */
function settledHow(fine: Fine) {
  if (fine.status === "PENDING") return payingOnline(fine) ? "Being paid online" : null;
  const how = fine.settlementSource ? SETTLED[fine.settlementSource] : null;
  const when = [how, fine.settledDate && `${how ? "on " : ""}${formatDate(fine.settledDate)}`].filter(Boolean).join(" ");
  return [when, fine.settledByName].filter(Boolean).join(", ") || null;
}

type Action = "pay" | "waive" | "refund" | "history";

const DIALOG_TITLE: Record<Action, string> = { pay: "Take payment", waive: "Waive fine", refund: "Refund", history: "Payment history" };

const SETTLING = ["settle-fine"];

/** Take payment, Waive, Refund and Payment history for whichever fine asked. */
export function useFineSettlement() {
  const [target, setTarget] = useState<{ fine: Fine; action: Action } | null>(null);
  const close = () => setTarget(null);
  useOnHide(close);
  // Closed while saving, a refusal would never be seen.
  const saving = useIsMutating({ mutationKey: SETTLING }) > 0;

  const dialog = (
    <Dialog open={target !== null} onOpenChange={(o) => !o && !saving && close()}>
      {target && (
        <DialogContent title={DIALOG_TITLE[target.action]} description={`${FINE_TYPE[target.fine.type]}, ${target.fine.bookTitle}`}>
          {target.action === "history" ? (
            <FineHistory fine={target.fine} load={finesApi.history} />
          ) : (
            <SettleForm fine={target.fine} action={target.action} onDone={close} />
          )}
        </DialogContent>
      )}
    </Dialog>
  );
  return { ask: (action: Action, fine: Fine) => setTarget({ fine, action }), dialog };
}

type SettleAction = Exclude<Action, "history">;

function settleSchema(action: SettleAction, most: number) {
  return z.object({ amount: z.string(), reason: z.string() }).superRefine((v, ctx) => {
    const amount = action === "waive" ? null : chargeProblem(v.amount, "Amount", most);
    if (amount) ctx.addIssue({ code: "custom", path: ["amount"], message: amount });
    if (action === "pay") return;
    const length = v.reason.trim().length;
    if (length === 0) ctx.addIssue({ code: "custom", path: ["reason"], message: "Say why, for the record" });
    if (length > MAX_FINE_REASON) ctx.addIssue({ code: "custom", path: ["reason"], message: "Use at most 500 characters" });
  });
}
type SettleValues = z.infer<ReturnType<typeof settleSchema>>;

function SettleForm({ fine, action, onDone }: { fine: Fine; action: SettleAction; onDone: () => void }) {
  const queryClient = useQueryClient();
  const most = action === "refund" ? refundable(fine) : fine.outstandingAmount;
  const [schema] = useState(() => settleSchema(action, most));
  const { register, handleSubmit, formState, setError } = useForm<SettleValues>({
    resolver: zodResolver(schema),
    defaultValues: { amount: String(most), reason: "" },
  });

  const save = useMutation({
    mutationKey: SETTLING,
    mutationFn: ({ amount, reason }: SettleValues) =>
      action === "pay"
        ? finesApi.takePayment(fine.id, Number(amount))
        : action === "waive"
          ? finesApi.waive(fine.id, reason.trim())
          : finesApi.refund(fine.id, Number(amount), reason.trim()),
    onSuccess: (updated, { amount }) => {
      const what = `${formatMoney(Number(amount))}, ${fine.bookTitle}`;
      if (action === "refund") toast.success("Refund recorded", { description: what });
      else if (action === "waive") toast.success("Waived", { description: `${formatMoney(most)}, ${fine.bookTitle}` });
      else if (updated.status === "PAID") toast.success("Paid", { description: what });
      else toast.success("Part payment recorded", { description: `${formatMoney(updated.outstandingAmount)} left to pay, ${fine.bookTitle}` });
      onDone();
    },
    onError: (err) => {
      applyFieldErrors(err, setError, ["amount", "reason"]);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.fines });
      if (action === "refund") void queryClient.invalidateQueries({ queryKey: queryKeys.payments });
    },
  });
  const shownOnField = Object.keys(formState.errors).length > 0;

  return (
    <form noValidate className="space-y-6" onSubmit={handleSubmit((v) => save.mutate(v))}>
      <FormError message={save.error && !shownOnField ? errorMessage(save.error) : null} />

      {action === "waive" && (
        <p className="text-sm leading-relaxed text-ink-soft">
          The member won’t have to pay the {formatMoney(most)} they owe.
          {fine.paidAmount > 0 && ` They’ve already paid ${formatMoney(fine.paidAmount)}, which you can refund afterwards.`} This can’t be undone.
        </p>
      )}
      {action === "refund" && (
        <p className="text-sm leading-relaxed text-ink-soft">
          Money paid online goes back the way it came. Hand back money paid at the desk yourself. This can’t be undone.
        </p>
      )}

      {action !== "waive" && (
        <Field
          label={action === "pay" ? "Amount taken (₹)" : "Amount to give back (₹)"}
          error={formState.errors.amount?.message}
          hint={action === "pay" ? `They owe ${formatMoney(most)}. If you take less, the rest stays to pay.` : `They’ve paid ${formatMoney(most)}.`}
        >
          <Input inputMode="decimal" autoComplete="off" className="tnum" {...register("amount")} />
        </Field>
      )}
      {action !== "pay" && (
        <Field label="Reason" error={formState.errors.reason?.message} hint="Only staff see this.">
          <Textarea rows={2} className="min-h-20" {...register("reason")} />
        </Field>
      )}

      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onDone} disabled={save.isPending}>
          Cancel
        </Button>
        <Button type="submit" variant={action === "pay" ? "primary" : "danger"} loading={save.isPending}>
          {action === "pay" ? "Record payment" : action === "waive" ? "Waive" : "Refund"}
        </Button>
      </div>
    </form>
  );
}

export type AskFine = ReturnType<typeof useFineSettlement>["ask"];

export const hasFineActions = (fine: Fine) => fine.status === "PENDING" || refundable(fine) > 0;

export function FineActions({ fine, ask }: { fine: Fine; ask: AskFine }) {
  const { paymentMinutes } = useFinePolicy();
  if (!hasFineActions(fine)) return null;
  if (payingOnline(fine)) {
    return (
      <p className="max-w-[36ch] text-sm leading-relaxed text-muted">
        {fine.paymentStatus === "PROCESSING"
          ? "The bank is still confirming it. You can settle this fine here if it fails."
          : `If they don’t finish, you can settle it here after ${paymentMinutes} minutes.`}
      </p>
    );
  }
  if (fine.status !== "PENDING") {
    return (
      <Button size="sm" variant="ghost" aria-label={`Refund: ${formatMoney(refundable(fine))} for ${fine.bookTitle}`} onClick={() => ask("refund", fine)}>
        Refund
      </Button>
    );
  }
  const about = `${formatMoney(fine.outstandingAmount)} for ${fine.bookTitle}`;
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="secondary" aria-label={`Take payment: ${about}`} onClick={() => ask("pay", fine)}>
        Take payment
      </Button>
      <Button size="sm" variant="ghost" aria-label={`Waive: ${about}`} onClick={() => ask("waive", fine)}>
        Waive
      </Button>
    </div>
  );
}

/** What has happened to a fine's amount since: part of it paid, or given back. */
export function FineAmountNote({ fine, className }: { fine: Fine; className?: string }) {
  const notes = [
    fine.status === "PENDING" && fine.paidAmount > 0 && `${formatMoney(fine.outstandingAmount)} left`,
    // A refund can still be on its way, or have failed: the history says which.
    fine.refundedAmount > 0 && `Refund: ${formatMoney(fine.refundedAmount)}`,
  ].filter(Boolean);
  return notes.length > 0 ? <span className={cn("block text-sm leading-5 text-muted", className)}>{notes.join(", ")}</span> : null;
}

const columns = (withMember: boolean) =>
  cn(
    "md:grid md:items-start md:gap-x-6",
    withMember
      ? "md:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_6rem_9.5rem] xl:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)_7rem_6rem_11.5rem_15rem]"
      : "md:grid-cols-[minmax(0,1.7fr)_6rem_9.5rem] xl:grid-cols-[minmax(0,1.9fr)_8rem_6rem_11.5rem_15rem]",
  );

export function FineList({
  query,
  scope,
  withMember,
  empty,
  onPageChange,
}: {
  query: UseQueryResult<PageResponse<Fine>>;
  /** See Listing. */
  scope?: string;
  /** Show whose fine it is. Off on a member's own page. */
  withMember?: boolean;
  empty: { title: string; description?: React.ReactNode };
  onPageChange: (page: number) => void;
}) {
  const settlement = useFineSettlement();
  const members = useMembersById(withMember ? (query.data?.content ?? []).map((f) => f.userId) : []);
  const grid = columns(!!withMember);

  return (
    <>
      <Listing
        query={query}
        scope={scope}
        noun={["fine", "fines"]}
        empty={empty}
        onPageChange={onPageChange}
        header={
          <div className={grid}>
            <span>Book</span>
            {withMember && <span>Member</span>}
            <span className="hidden xl:block">Type</span>
            <span className="text-right">Amount</span>
            <span>Status</span>
          </div>
        }
        row={(fine) => {
          const how = settledHow(fine);
          return (
            <div className={cn("relative py-5", grid)}>
              <div className="min-w-0 pr-28 md:pr-0">
                <p className="font-display text-xl leading-snug text-ink wrap-break-word">{fine.bookTitle}</p>
                <p className="mt-1 text-sm text-muted wrap-break-word">
                  <span className="text-ink-soft xl:hidden">
                    {FINE_TYPE[fine.type]}
                    {fine.reason && ": "}
                  </span>
                  {fine.reason}
                </p>
                {fine.waiverReason && <p className="mt-1 text-sm text-ink-soft wrap-break-word">Waived: {fine.waiverReason}</p>}
              </div>
              {withMember && <MemberLink id={fine.userId} member={members.get(fine.userId)} className="mt-1 md:mt-0.5" />}
              <p className="hidden pt-0.5 leading-7 text-ink-soft xl:block">{FINE_TYPE[fine.type]}</p>
              <p className="absolute right-0 top-5 text-lg leading-7 text-ink tnum md:static md:pt-0.5 text-right md:text-base">
                {formatMoney(fine.amount)}
                <FineAmountNote fine={fine} />
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 md:mt-0 md:block">
                <FineBadge status={fine.status} />
                {how && <p className="text-sm text-muted md:mt-1.5 md:text-xs md:leading-relaxed">{how}</p>}
                {hasHistory(fine) && (
                  <button
                    type="button"
                    aria-label={`Payment history: ${fine.bookTitle}`}
                    onClick={() => settlement.ask("history", fine)}
                    className="tap group text-sm text-ink-soft hover:text-ink md:mt-1 md:block md:text-xs"
                  >
                    <span className="draw-link">Payment history</span>
                  </button>
                )}
              </div>
              {hasFineActions(fine) && (
                <div className="mt-4 md:col-span-full xl:col-span-1 xl:mt-0 xl:justify-self-end">
                  <FineActions fine={fine} ask={settlement.ask} />
                </div>
              )}
            </div>
          );
        }}
      />
      {settlement.dialog}
    </>
  );
}
