"use client";

import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useOnHide } from "@/app/(auth)/use-on-hide";
import { CopyText } from "@/components/desk/copy-text";
import { MemberLink, useMembersById } from "@/components/desk/members";
import { DESK_PAGE_SIZE, useClampPage, useListParams } from "@/components/desk/use-list-params";
import { FilterTabs } from "@/components/library/listing";
import { GATEWAY, PAYMENT_TYPE, PaymentBadge, RefundBadge, refundRoute } from "@/components/library/status";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DataTable, type Column } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/misc";
import { errorMessage } from "@/lib/api/client";
import { paymentsApi } from "@/lib/api/endpoints";
import type { Payment, PaymentType, Refund } from "@/lib/api/types";
import { queryKeys } from "@/lib/query-config";
import { formatDate, formatMoney } from "@/lib/utils";

const TABS = [
  { value: "all", label: "All" },
  { value: "MEMBERSHIP", label: "Memberships" },
  { value: "FINE", label: "Fines" },
  { value: "refunds", label: "Refunds" },
  { value: "failed", label: "Failed refunds" },
] as const satisfies ReadonlyArray<{ value: PaymentType | "all" | "refunds" | "failed"; label: string }>;
type Tab = (typeof TABS)[number]["value"];
type RefundTab = Extract<Tab, "refunds" | "failed">;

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
        className="mb-4"
      />
      {tab === "refunds" || tab === "failed" ? <RefundList key="refunds" tab={tab} /> : <PaymentList key="payments" tab={tab} />}
    </>
  );
}

const timeFmt = new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" });

/** The day, and the time quieter after it; the time drops under the day when the table is short of room. */
function When({ at }: { at: string | null }) {
  const d = at ? new Date(at) : null;
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1.5 whitespace-nowrap tnum">
      <span>{formatDate(at)}</span>
      {d && !Number.isNaN(d.getTime()) && <span className="text-[0.8125rem] text-muted">{timeFmt.format(d)}</span>}
    </span>
  );
}

/** Long names are cut short so a row stays one line high. */
const memberCell = "max-w-[13rem] whitespace-nowrap [&>span]:truncate";

const None = () => <span className="text-muted">—</span>;

/** Why the gateway said no. */
const Failure = ({ reason }: { reason: string | null }) =>
  reason ? <p className="mt-0.5 max-w-80 whitespace-normal text-[0.8125rem] leading-5 text-danger wrap-break-word">{reason}</p> : null;

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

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

  const columns: Column<Payment>[] = [
    { key: "date", header: "Date", cell: (p) => <When at={p.initiatedPaymentAt ?? p.completedPaymentAt} /> },
    { key: "member", header: "Member", cell: (p) => <MemberLink id={p.userId} member={members.get(p.userId)} className={memberCell} /> },
    { key: "type", header: "Type", cell: (p) => PAYMENT_TYPE[p.paymentType] },
    { key: "gateway", header: "Gateway", cell: (p) => GATEWAY[p.paymentGateway] },
    { key: "status", header: "Status", cell: (p) => <PaymentBadge status={p.paymentStatus} /> },
    { key: "amount", header: "Amount", align: "right", cell: (p) => <span className="font-medium text-ink">{formatMoney(p.amount, p.currency)}</span> },
    {
      key: "refunded",
      header: "Refunded",
      align: "right",
      cell: (p) =>
        p.refundedAmount > 0 ? (
          <span className="whitespace-nowrap">
            <span className="sr-only">Refund: </span>
            {formatMoney(p.refundedAmount, p.currency)}
          </span>
        ) : (
          <None />
        ),
    },
    {
      key: "transaction",
      header: "Transaction",
      cell: (p) => (
        // Room for a whole ID, so it doesn't break mid-way while the table has space.
        <div className="min-w-44">
          <CopyText value={p.transactionId} label="transaction ID" />
          <Failure reason={p.failureReason} />
        </div>
      ),
    },
  ];

  return (
    <DataTable
      query={query}
      columns={columns}
      caption="Payments"
      minWidth="min-w-[60rem]"
      noun={["payment", "payments"]}
      empty={{ title: "No payments yet", description: "Online payments for memberships and fines show up here." }}
      onPageChange={(p) => list.goTo(p)}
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

  const columns: Column<Refund>[] = [
    { key: "date", header: "Date", cell: (r) => <When at={r.createdAt} /> },
    { key: "member", header: "Member", cell: (r) => <MemberLink id={r.userId} member={members.get(r.userId)} className={memberCell} /> },
    {
      key: "reason",
      header: "Reason",
      cell: (r) => (
        <div className="min-w-48 max-w-80">
          <p className="text-ink-soft wrap-break-word">{r.reason ?? "Refund"}</p>
          <p className="text-[0.8125rem] text-muted">{sentence(refundRoute(r))}</p>
          {r.status === "FAILED" && <Failure reason={r.failureReason} />}
        </div>
      ),
    },
    { key: "status", header: "Status", cell: (r) => <RefundBadge status={r.status} /> },
    { key: "amount", header: "Amount", align: "right", cell: (r) => <span className="font-medium text-ink">{formatMoney(r.amount, r.currency)}</span> },
    {
      key: "reference",
      header: "Reference",
      cell: (r) =>
        r.gatewayRefundId ? (
          <div className="min-w-40">
            <CopyText value={r.gatewayRefundId} label="refund reference" />
          </div>
        ) : (
          <None />
        ),
    },
  ];

  return (
    <>
      <DataTable
        query={query}
        columns={columns}
        caption={tab === "failed" ? "Failed refunds" : "Refunds"}
        minWidth="min-w-[60rem]"
        noun={["refund", "refunds"]}
        empty={
          tab === "failed"
            ? { title: "No failed refunds", description: "A refund the gateway turns down waits here until you try it again, or give the money back another way." }
            : { title: "No refunds yet", description: "Refund a fine from the Fines page." }
        }
        onPageChange={(p) => list.goTo(p)}
        actions={(r) =>
          r.status === "FAILED" && (
            // Side by side when there's room, one above the other when there isn't.
            <div className="flex flex-wrap justify-end gap-1.5">
              <Button
                size="xs"
                variant="secondary"
                loading={retry.isPending && retry.variables.id === r.id}
                aria-label={`Try again: ${formatMoney(r.amount, r.currency)} refund`}
                onClick={() => retry.mutate(r)}
              >
                Try again
              </Button>
              <Button
                size="xs"
                variant="ghost"
                disabled={retry.isPending && retry.variables.id === r.id}
                aria-label={`Refunded another way: ${formatMoney(r.amount, r.currency)}`}
                onClick={() => setSettling(r)}
              >
                Refunded another way
              </Button>
            </div>
          )
        }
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
