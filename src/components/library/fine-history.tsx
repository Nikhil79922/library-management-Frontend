"use client";

import { useQuery } from "@tanstack/react-query";
import { GATEWAY, PaymentBadge, RefundBadge, refundRoute } from "@/components/library/status";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/api/client";
import type { Fine, FineHistory as History, FinePayment, Refund } from "@/lib/api/types";
import { queryKeys } from "@/lib/query-config";
import { formatDate, formatMoney } from "@/lib/utils";

export const hasHistory = (fine: Fine) => fine.paymentId !== null || fine.paidAmount > 0 || fine.refundedAmount > 0;

/** "Paid with Razorpay" once it went through; until then, or if it didn't, just the payment (its badge says how it stands). */
function paidHow(p: FinePayment) {
  const what = p.paymentStatus === "CONFIRMED" ? "Paid" : "Payment";
  return p.paymentGateway ? `${what} with ${GATEWAY[p.paymentGateway]}` : `${what} at the desk`;
}
const refundedHow = (r: Refund) => `Refund ${refundRoute(r)}`;

/**
 * Every payment towards a fine, and every refund of one, newest first. Members and staff read it from different
 * addresses; `date` lets each side write dates the way the rest of its pages do.
 */
export function FineHistory({ fine, load, date = formatDate }: { fine: Fine; load: (id: number) => Promise<History>; date?: (iso: string) => string }) {
  const history = useQuery({ queryKey: [...queryKeys.fines, "history", fine.id], queryFn: () => load(fine.id) });

  if (history.isPending) {
    return (
      <div className="divide-y divide-rule rounded-lg border border-rule" role="status" aria-label="Loading">
        {[0, 1].map((i) => (
          <div key={i} className="flex items-start justify-between gap-4 px-4 py-3.5">
            <div className="flex-1">
              <div className="skeleton h-4 w-2/5 rounded" />
              <div className="skeleton mt-2 h-3.5 w-1/4 rounded" />
            </div>
            <div className="skeleton h-4 w-14 rounded" />
          </div>
        ))}
      </div>
    );
  }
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
        <li key={e.key} className="flex items-start justify-between gap-4 px-4 py-3.5">
          <span className="min-w-0">
            <span className="block font-medium text-ink">{e.what}</span>
            <span className="mt-0.5 block text-[0.8125rem] text-muted tnum">{date(e.at)}</span>
            {e.note && <span className="mt-1.5 block text-[0.8125rem] leading-5 text-ink-soft wrap-break-word">{e.note}</span>}
          </span>
          <span className="flex shrink-0 flex-col items-end gap-1.5">
            <span className="font-semibold text-ink tnum">{e.amount < 0 ? `−${formatMoney(-e.amount)}` : formatMoney(e.amount)}</span>
            {e.badge}
          </span>
        </li>
      ))}
    </ul>
  );
}
