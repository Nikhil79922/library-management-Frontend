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
import { Button } from "@/components/ui/button";
import { DataTable, IdCell, type Column, type TableSort } from "@/components/ui/data-table";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, FormError, Input, Textarea } from "@/components/ui/field";
import { chargeProblem, payingOnline, refundable } from "@/lib/amounts";
import { errorMessage } from "@/lib/api/client";
import { finesApi } from "@/lib/api/endpoints";
import type { Fine, FineSettlementSource, FineStatus, PageResponse } from "@/lib/api/types";
import { applyFieldErrors, useFinePolicy } from "@/lib/hooks";
import { queryKeys } from "@/lib/query-config";
import { cn, formatDate, formatMoney } from "@/lib/utils";
import { Figures } from "./loan-dialogs";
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

/** The fine's figures, ending in what this dialog is about: what's owed, what would be waived, or what can go back. */
function settleFigures(fine: Fine, action: SettleAction, most: number) {
  return [
    { label: "Fine", value: formatMoney(fine.amount) },
    fine.paidAmount > 0 && { label: "Paid so far", value: formatMoney(fine.paidAmount) },
    fine.refundedAmount > 0 && { label: "Given back", value: `−${formatMoney(fine.refundedAmount)}` },
    {
      label: action === "pay" ? "Left to pay" : action === "waive" ? "To waive" : "Can be given back",
      value: formatMoney(most),
      strong: true,
    },
  ];
}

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
    <form noValidate className="space-y-5" onSubmit={handleSubmit((v) => save.mutate(v))}>
      <FormError message={save.error && !shownOnField ? errorMessage(save.error) : null} />

      <Figures rows={settleFigures(fine, action, most)} />

      {action === "waive" && (
        <p className="text-sm leading-6 text-ink-soft">
          The member won’t have to pay the {formatMoney(most)} they owe.
          {fine.paidAmount > 0 && ` They’ve already paid ${formatMoney(fine.paidAmount)}, which you can refund afterwards.`} This can’t be undone.
        </p>
      )}
      {action === "refund" && (
        <p className="text-sm leading-6 text-ink-soft">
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
      <p className="max-w-[30ch] whitespace-normal text-left text-[0.8125rem] leading-5 text-muted">
        {fine.paymentStatus === "PROCESSING"
          ? "The bank is still confirming it. You can settle this fine here if it fails."
          : `If they don’t finish, you can settle it here after ${paymentMinutes} minutes.`}
      </p>
    );
  }
  if (fine.status !== "PENDING") {
    return (
      <Button size="xs" variant="ghost" aria-label={`Refund: ${formatMoney(refundable(fine))} for ${fine.bookTitle}`} onClick={() => ask("refund", fine)}>
        Refund
      </Button>
    );
  }
  const about = `${formatMoney(fine.outstandingAmount)} for ${fine.bookTitle}`;
  return (
    <div className="flex justify-end gap-1.5">
      <Button size="xs" variant="secondary" aria-label={`Take payment: ${about}`} onClick={() => ask("pay", fine)}>
        Take payment
      </Button>
      <Button size="xs" variant="ghost" aria-label={`Waive: ${about}`} onClick={() => ask("waive", fine)}>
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
  return notes.length > 0 ? <span className={cn("block text-[0.8125rem] font-normal leading-5 text-muted", className)}>{notes.join(", ")}</span> : null;
}

export function FineList({
  query,
  scope = "",
  withMember,
  empty,
  onPageChange,
  toolbar,
  sort,
  className,
}: {
  query: UseQueryResult<PageResponse<Fine>>;
  /** What the list is showing (a tab, a filter). */
  scope?: string;
  /** Show whose fine it is. Off on a member's own page. */
  withMember?: boolean;
  empty: { title: string; description?: React.ReactNode; action?: React.ReactNode };
  onPageChange: (page: number) => void;
  /** Filters, tabs and sort, at the top of the table's card. */
  toolbar?: React.ReactNode;
  /** Makes the date and amount headings sort the list. Leave out where the order is fixed. */
  sort?: TableSort;
  className?: string;
}) {
  const settlement = useFineSettlement();
  const members = useMembersById(withMember ? (query.data?.content ?? []).map((f) => f.userId) : []);

  const columns: Column<Fine>[] = [
    { key: "id", header: "ID", cell: (fine) => <IdCell id={fine.id} />, className: "w-16" },
    { key: "book", header: "Book", cell: (fine) => <FineAbout fine={fine} /> },
    ...(withMember
      ? [
          {
            key: "member",
            header: "Member",
            cell: (fine: Fine) => (
              <div className="min-w-24 max-w-40">
                <MemberLink id={fine.userId} member={members.get(fine.userId)} className="block truncate pointer-coarse:leading-11" />
              </div>
            ),
          } satisfies Column<Fine>,
        ]
      : []),
    { key: "type", header: "Type", cell: (fine) => FINE_TYPE[fine.type], className: "whitespace-nowrap" },
    { key: "added", header: "Added", sort: "createdAt", firstDir: "desc", cell: (fine) => formatDate(fine.createdAt), className: "whitespace-nowrap tnum" },
    {
      key: "amount",
      header: "Amount",
      sort: "amount",
      firstDir: "desc",
      align: "right",
      cell: (fine) => (
        <>
          <span className="whitespace-nowrap font-medium text-ink">{formatMoney(fine.amount)}</span>
          <FineAmountNote fine={fine} className="ml-auto max-w-32 text-xs" />
        </>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (fine) => {
        const how = settledHow(fine);
        return (
          <div className="min-w-32 max-w-52">
            <FineBadge status={fine.status} />
            {how && <p className="mt-1 text-xs leading-4 text-muted">{how}</p>}
            {hasHistory(fine) && (
              <button
                type="button"
                aria-label={`Payment history: ${fine.bookTitle}`}
                onClick={() => settlement.ask("history", fine)}
                className="tap mt-1 block text-xs font-medium text-accent hover:underline"
              >
                Payment history
              </button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <>
      <DataTable
        query={query}
        toolbar={toolbar}
        className={className}
        columns={columns}
        sort={sort}
        minWidth={withMember ? "min-w-[920px]" : "min-w-[780px]"}
        noun={["fine", "fines"]}
        empty={empty}
        onPageChange={onPageChange}
        rowKey={(fine) => `${scope}:${fine.id}`}
        actions={(fine) => (hasFineActions(fine) ? <FineActions fine={fine} ask={settlement.ask} /> : null)}
      />
      {settlement.dialog}
    </>
  );
}

/** The book, and why it was fined: the reason given, and staff's reason for waiving it. */
function FineAbout({ fine }: { fine: Fine }) {
  return (
    <div className="min-w-44 max-w-88">
      {/* Sized by the column, not the title, so a long title is cut short before the table has to scroll. */}
      <div className="w-0 min-w-full truncate font-medium text-ink" title={fine.bookTitle}>
        {fine.bookTitle}
      </div>
      {fine.reason && (
        <p className="line-clamp-2 text-[0.8125rem] text-muted wrap-break-word" title={fine.reason}>
          {fine.reason}
        </p>
      )}
      {fine.waiverReason && <p className="line-clamp-2 text-[0.8125rem] text-ink-soft wrap-break-word">Waived: {fine.waiverReason}</p>}
    </div>
  );
}
