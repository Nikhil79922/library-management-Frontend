"use client";

import { useQuery } from "@tanstack/react-query";
import { GATEWAY, PaymentBadge, RefundBadge, refundRoute } from "@/components/library/status";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/api/client";
import type { Fine, FineHistory as History, FinePayment, Refund } from "@/lib/api/types";
import { queryKeys } from "@/lib/query-config";
import { formatDate, formatMoney } from "@/lib/utils";

export const hasHistory = (fine: Fine) => fine.paymentId !== null || fine.paidAmount > 0 || fine.refundedAmount > 0;

const paidHow = (p: FinePayment) => (p.paymentGateway ? `Paid with ${GATEWAY[p.paymentGateway]}` : "Paid at the desk");
const refundedHow = (r: Refund) => `Refund ${refundRoute(r)}`;

/** Every payment towards a fine, and every refund of one. Members and staff read it from different addresses. */
export function FineHistory({ fine, load }: { fine: Fine; load: (id: number) => Promise<History> }) {
  const history = useQuery({ queryKey: [...queryKeys.fines, "history", fine.id], queryFn: () => load(fine.id) });

  if (history.isPending) return <div className="skeleton h-24 w-full rounded-lg" role="status" aria-label="Loading" />;
  if (history.isError) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-danger">{errorMessage(history.error)}</p>
        <Button size="sm" variant="secondary" onClick={() => void history.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const entries = [
    ...history.data.payments.map((p) => ({ key: `p${p.id}`, at: p.createdAt, what: paidHow(p), amount: p.amount, badge: <PaymentBadge status={p.paymentStatus} />, note: null })),
    ...history.data.refunds.map((r) => ({
      key: `r${r.id}`,
      at: r.createdAt,
      what: refundedHow(r),
      amount: -r.amount,
      badge: <RefundBadge status={r.status} />,
      note: [r.reason, r.failureReason].filter(Boolean).join(". ") || null,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  // Fines paid before payments were kept one by one have only their own record of it.
  if (history.data.payments.length === 0 && fine.paidAmount > 0) {
    const how = fine.settlementSource === "ONLINE_PAYMENT" ? "Paid online" : "Paid at the desk";
    entries.push({ key: "fine", at: fine.settledDate ?? fine.createdAt, what: how, amount: fine.paidAmount, badge: <PaymentBadge status="CONFIRMED" />, note: null });
  }

  if (entries.length === 0) return <p className="text-sm text-muted">Nothing has been paid towards this fine.</p>;
  return (
    <ul className="divide-y divide-rule overflow-hidden rounded-lg border border-rule text-sm">
      {entries.map((e) => (
        <li key={e.key} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-4 gap-y-1 px-3.5 py-3">
          <span className="min-w-0">
            <span className="block font-medium text-ink">{e.what}</span>
            <span className="block text-[0.8125rem] text-muted tnum">{formatDate(e.at)}</span>
          </span>
          {e.badge}
          <span className={e.amount < 0 ? "text-right font-medium text-danger tnum" : "text-right font-medium text-ink tnum"}>
            {e.amount < 0 ? `−${formatMoney(-e.amount)}` : formatMoney(e.amount)}
          </span>
          {e.note && <span className="col-span-full text-[0.8125rem] text-muted wrap-break-word">{e.note}</span>}
        </li>
      ))}
    </ul>
  );
}
