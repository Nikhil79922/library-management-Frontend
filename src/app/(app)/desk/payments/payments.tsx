"use client";

import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useOnHide } from "@/app/(auth)/use-on-hide";
import { CopyText } from "@/components/desk/copy-text";
import { MemberLink, useMembersById } from "@/components/desk/members";
import { DESK_PAGE_SIZE, useClampPage, useListParams } from "@/components/desk/use-list-params";
import { FilterTabs, Listing } from "@/components/library/listing";
import { GATEWAY, PAYMENT_TYPE, PaymentBadge, RefundBadge, refundRoute } from "@/components/library/status";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PageHeader } from "@/components/ui/misc";
import { errorMessage } from "@/lib/api/client";
import { paymentsApi } from "@/lib/api/endpoints";
import type { Payment, PaymentType, Refund } from "@/lib/api/types";
import { queryKeys } from "@/lib/query-config";
import { cn, formatDate, formatMoney } from "@/lib/utils";

const TABS = [
  { value: "all", label: "All" },
  { value: "MEMBERSHIP", label: "Memberships" },
  { value: "FINE", label: "Fines" },
  { value: "refunds", label: "Refunds" },
  { value: "failed", label: "Failed refunds" },
] as const satisfies ReadonlyArray<{ value: PaymentType | "all" | "refunds" | "failed"; label: string }>;
type Tab = (typeof TABS)[number]["value"];
type RefundTab = Extract<Tab, "refunds" | "failed">;

const grid =
  "md:grid md:grid-cols-[7rem_minmax(0,1.2fr)_minmax(0,1fr)_7rem_6rem] md:items-start md:gap-x-6 xl:grid-cols-[7.5rem_minmax(0,1.2fr)_minmax(0,0.9fr)_7.5rem_6.5rem_minmax(0,1.6fr)]";

export function Payments() {
  const list = useListParams();
  const tab = list.oneOf("show", TABS.map((t) => t.value));

  return (
    <>
      <PageHeader title="Payments" description="Every online payment and every refund, newest first. Money taken at the desk shows under Fines." />
      <FilterTabs
        id="desk-payments"
        label="Show payments"
        value={tab}
        options={TABS}
        onChange={(v) => list.set({ show: v === "all" ? null : v, page: null })}
      />
      {tab === "refunds" || tab === "failed" ? <RefundList key="refunds" tab={tab} /> : <PaymentList key="payments" tab={tab} />}
    </>
  );
}

function Columns({ last }: { last: string }) {
  return (
    <div className={grid}>
      <span>Date</span>
      <span>Member</span>
      <span>For</span>
      <span>Status</span>
      <span className="text-right">Amount</span>
      <span className="hidden xl:block xl:pl-6">{last}</span>
    </div>
  );
}

const amountCell = "absolute right-0 top-5 text-right leading-6 text-ink tnum md:static";

function PaymentList({ tab }: { tab: Exclude<Tab, RefundTab> }) {
  const list = useListParams();
  const page = list.page();
  const q = { page, size: DESK_PAGE_SIZE, sort: "id,desc" };
  const query = useQuery({
    queryKey: [...queryKeys.payments, "desk", { tab, ...q }],
    queryFn: () => paymentsApi.all(tab === "all" ? undefined : tab, q),
    placeholderData: keepPreviousData,
  });
  useClampPage(query.data, query.isPlaceholderData, page, (p) => list.goTo(p));
  const members = useMembersById((query.data?.content ?? []).map((p) => p.userId));

  return (
    <Listing
      query={query}
      scope={tab}
      noun={["payment", "payments"]}
      empty={{ title: "No payments yet", description: "Online payments for memberships and fines show up here." }}
      onPageChange={(p) => list.goTo(p)}
      header={<Columns last="Transaction" />}
      row={(p: Payment) => (
        <div className={cn("relative py-5", grid)}>
          <p className="text-sm leading-6 text-muted tnum">{formatDate(p.initiatedPaymentAt ?? p.completedPaymentAt)}</p>
          <MemberLink id={p.userId} member={members.get(p.userId)} />
          <div className="min-w-0 leading-6">
            <p className="text-ink-soft">{PAYMENT_TYPE[p.paymentType]}</p>
            <p className="text-sm text-muted">with {GATEWAY[p.paymentGateway]}</p>
          </div>
          <div className="mt-3 md:mt-0">
            <PaymentBadge status={p.paymentStatus} />
          </div>
          <div className={amountCell}>
            <p>{formatMoney(p.amount, p.currency)}</p>
            {p.refundedAmount > 0 && <p className="text-sm leading-5 text-muted">Refund: {formatMoney(p.refundedAmount, p.currency)}</p>}
          </div>
          <div className="mt-2 min-w-0 md:col-span-full xl:col-span-1 xl:mt-0 xl:pl-6">
            <CopyText value={p.transactionId} label="transaction ID" />
            {p.failureReason && <p className="mt-1 text-sm text-danger wrap-break-word">{p.failureReason}</p>}
          </div>
        </div>
      )}
    />
  );
}

function RefundList({ tab }: { tab: RefundTab }) {
  const list = useListParams();
  const queryClient = useQueryClient();
  const page = list.page();
  const q = { page, size: DESK_PAGE_SIZE, sort: "id,desc" };
  const query = useQuery({
    queryKey: [...queryKeys.payments, "refunds", { tab, ...q }],
    queryFn: () => paymentsApi.refunds(tab === "failed" ? "FAILED" : undefined, q),
    placeholderData: keepPreviousData,
    // The library sends refunds out about once a minute. One on its way can take days, so it isn't watched.
    refetchInterval: ({ state }) => (state.data?.content.some((r) => r.status === "PENDING") ? 20_000 : false),
  });
  useClampPage(query.data, query.isPlaceholderData, page, (p) => list.goTo(p));
  const members = useMembersById((query.data?.content ?? []).map((r) => r.userId));

  const refreshRefunds = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.payments });
    // A fine's payment history lists its refunds.
    void queryClient.invalidateQueries({ queryKey: queryKeys.fines });
  };

  const retry = useMutation({
    mutationFn: (refund: Refund) => paymentsApi.retryRefund(refund.id),
    onSuccess: (refund) => toast.success("Trying again", { description: `${formatMoney(refund.amount, refund.currency)} goes out within a few minutes.` }),
    onError: (err) => toast.error(errorMessage(err)),
    onSettled: refreshRefunds,
  });

  const [settling, setSettling] = useState<Refund | null>(null);
  useOnHide(() => setSettling(null));
  const complete = useMutation({
    mutationFn: (refund: Refund) => paymentsApi.completeRefund(refund.id),
    onSuccess: (refund) => toast.success("Marked as refunded", { description: `${formatMoney(refund.amount, refund.currency)}, given back another way.` }),
    onError: (err) => toast.error(errorMessage(err)),
    onSettled: () => {
      setSettling(null);
      refreshRefunds();
    },
  });

  return (
    <>
      <Listing
        query={query}
        scope={tab}
        noun={["refund", "refunds"]}
        empty={
          tab === "failed"
            ? { title: "No failed refunds", description: "A refund the gateway turns down waits here until you try it again, or give the money back another way." }
            : { title: "No refunds yet", description: "Refund a fine from the Fines page." }
        }
        onPageChange={(p) => list.goTo(p)}
        header={<Columns last="Reference" />}
        row={(r: Refund) => (
          <div className={cn("relative py-5", grid)}>
            <p className="text-sm leading-6 text-muted tnum">{formatDate(r.createdAt)}</p>
            <MemberLink id={r.userId} member={members.get(r.userId)} />
            <div className="min-w-0 leading-6">
              <p className="text-ink-soft wrap-break-word">{r.reason ?? "Refund"}</p>
              <p className="text-sm text-muted">{refundRoute(r)}</p>
            </div>
            <div className="mt-3 md:mt-0">
              <RefundBadge status={r.status} />
            </div>
            <p className={amountCell}>{formatMoney(r.amount, r.currency)}</p>
            <div className="mt-2 min-w-0 empty:hidden md:col-span-full xl:col-span-1 xl:mt-0 xl:pl-6">
              {r.gatewayRefundId && <CopyText value={r.gatewayRefundId} label="refund reference" />}
              {r.status === "FAILED" && (
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                  <p className="min-w-0 text-sm text-danger wrap-break-word">{r.failureReason}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={retry.isPending && retry.variables.id === r.id}
                      aria-label={`Try again: ${formatMoney(r.amount, r.currency)} refund`}
                      onClick={() => retry.mutate(r)}
                    >
                      Try again
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={retry.isPending && retry.variables.id === r.id}
                      aria-label={`Refunded another way: ${formatMoney(r.amount, r.currency)}`}
                      onClick={() => setSettling(r)}
                    >
                      Refunded another way
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      />
      <ConfirmDialog
        open={settling !== null}
        onOpenChange={(o) => !o && !complete.isPending && setSettling(null)}
        title="Refunded another way"
        description="Only once you’ve given the money back yourself, for example in the gateway’s dashboard or in cash. Donrifa won’t try to send it again."
        confirmLabel={settling ? `I’ve given back ${formatMoney(settling.amount, settling.currency)}` : "Confirm"}
        tone="primary"
        loading={complete.isPending}
        onConfirm={() => settling && complete.mutate(settling)}
      />
    </>
  );
}
