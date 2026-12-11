"use client";

import { useState } from "react";
import { useMutation, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { toast } from "sonner";
import { useOnHide } from "@/app/(auth)/use-on-hide";
import { FINE_TYPE, FineBadge } from "@/components/library/status";
import { Listing } from "@/components/library/listing";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormError } from "@/components/ui/field";
import { errorMessage } from "@/lib/api/client";
import { finesApi } from "@/lib/api/endpoints";
import type { Fine, FineSettlementSource, FineStatus, PageResponse } from "@/lib/api/types";
import { queryKeys } from "@/lib/query-config";
import { cn, formatDate, formatMoney } from "@/lib/utils";
import { MemberLink, useMembersById } from "./members";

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

/** "At the desk on Dec 3, 2026" */
function settledHow(fine: Fine) {
  if (fine.status === "PENDING") return null;
  const how = fine.settlementSource ? SETTLED[fine.settlementSource] : null;
  return [how, fine.settledDate && `${how ? "on " : ""}${formatDate(fine.settledDate)}`].filter(Boolean).join(" ") || null;
}

type Action = "pay" | "waive";

/** Mark as paid / Waive, with a confirmation that also carries the server's refusal (e.g. an online payment in progress). */
export function useFineSettlement() {
  const queryClient = useQueryClient();
  const [target, setTarget] = useState<{ fine: Fine; action: Action } | null>(null);
  // Outlives `target` so the dialog keeps its words while it animates out.
  const [last, setLast] = useState(target);
  if (target && target !== last) setLast(target);

  const mutation = useMutation({
    mutationFn: ({ fine, action }: { fine: Fine; action: Action }) => (action === "pay" ? finesApi.markPaid(fine.id) : finesApi.waive(fine.id)),
    onSuccess: (fine, { action }) => {
      toast.success(action === "pay" ? "Marked as paid" : "Waived", { description: `${formatMoney(fine.amount)}, ${fine.bookTitle}` });
      setTarget(null);
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: queryKeys.fines }),
  });
  useOnHide(() => setTarget(null));

  const ask = (action: Action, fine: Fine) => {
    mutation.reset();
    setTarget({ fine, action });
  };

  const dialog = last && (
    <ConfirmDialog
      open={target !== null}
      onOpenChange={(o) => !o && setTarget(null)}
      title={last.action === "pay" ? `Mark ${formatMoney(last.fine.amount)} as paid?` : `Waive ${formatMoney(last.fine.amount)}?`}
      description={
        <div className="space-y-3">
          <p>
            {last.action === "pay"
              ? `Only do this once you’ve taken the money at the desk for “${last.fine.bookTitle}”.`
              : `The member won’t have to pay this fine for “${last.fine.bookTitle}”.`}{" "}
            This can’t be undone.
          </p>
          <FormError message={mutation.error ? errorMessage(mutation.error) : null} />
        </div>
      }
      confirmLabel={last.action === "pay" ? "Mark as paid" : "Waive"}
      tone={last.action === "pay" ? "primary" : "danger"}
      loading={mutation.isPending}
      onConfirm={() => mutation.mutate(last)}
    />
  );
  return { ask, dialog };
}

export function FineActions({ fine, ask }: { fine: Fine; ask: (action: Action, fine: Fine) => void }) {
  if (fine.status !== "PENDING") return null;
  const about = `${formatMoney(fine.amount)} for ${fine.bookTitle}`;
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="secondary" aria-label={`Mark as paid: ${about}`} onClick={() => ask("pay", fine)}>
        Mark as paid
      </Button>
      <Button size="sm" variant="ghost" aria-label={`Waive: ${about}`} onClick={() => ask("waive", fine)}>
        Waive
      </Button>
    </div>
  );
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
              <div className="min-w-0">
                <p className="pr-24 font-display text-xl leading-snug text-ink wrap-break-word md:pr-0">{fine.bookTitle}</p>
                <p className="mt-1 text-sm text-muted wrap-break-word">
                  <span className="text-ink-soft xl:hidden">
                    {FINE_TYPE[fine.type]}
                    {fine.reason && ": "}
                  </span>
                  {fine.reason}
                </p>
              </div>
              {withMember && <MemberLink id={fine.userId} member={members.get(fine.userId)} className="mt-1 md:mt-0.5" />}
              <p className="hidden pt-0.5 leading-7 text-ink-soft xl:block">{FINE_TYPE[fine.type]}</p>
              <p className="absolute right-0 top-5 text-lg leading-7 text-ink tnum md:static md:pt-0.5 md:text-right md:text-base">{formatMoney(fine.amount)}</p>
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 md:mt-0 md:block">
                <FineBadge status={fine.status} />
                {how && <p className="text-sm text-muted md:mt-1.5 md:text-xs">{how}</p>}
              </div>
              {fine.status === "PENDING" && (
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
