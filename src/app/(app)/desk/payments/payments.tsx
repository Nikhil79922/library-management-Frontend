"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CopyText } from "@/components/desk/copy-text";
import { MemberLink, useMembersById } from "@/components/desk/members";
import { DESK_PAGE_SIZE, useClampPage, useListParams } from "@/components/desk/use-list-params";
import { Listing } from "@/components/library/listing";
import { GATEWAY, PAYMENT_TYPE, PaymentBadge } from "@/components/library/status";
import { PageHeader } from "@/components/ui/misc";
import { paymentsApi } from "@/lib/api/endpoints";
import { queryKeys } from "@/lib/query-config";
import { cn, formatDate, formatMoney } from "@/lib/utils";

const grid =
  "md:grid md:grid-cols-[7rem_minmax(0,1.2fr)_minmax(0,1fr)_7rem_6rem] md:items-start md:gap-x-6 xl:grid-cols-[7.5rem_minmax(0,1.2fr)_minmax(0,0.9fr)_7.5rem_6.5rem_minmax(0,1.6fr)]";

export function Payments() {
  const list = useListParams();
  const page = list.page();
  const q = { page, size: DESK_PAGE_SIZE, sort: "id,desc" };
  const query = useQuery({
    queryKey: [...queryKeys.payments, "desk", q],
    queryFn: () => paymentsApi.all(q),
    placeholderData: keepPreviousData,
  });
  useClampPage(query.data, query.isPlaceholderData, page, (p) => list.goTo(p));
  const members = useMembersById((query.data?.content ?? []).map((p) => p.userId));

  return (
    <>
      <PageHeader title="Payments" description="Every online payment, newest first. Money taken at the desk shows under Fines." />
      <Listing
        query={query}
        noun={["payment", "payments"]}
        empty={{ title: "No payments yet", description: "Online payments for memberships and fines show up here." }}
        onPageChange={(p) => list.goTo(p)}
        header={
          <div className={grid}>
            <span>Date</span>
            <span>Member</span>
            <span>For</span>
            <span>Status</span>
            <span className="text-right">Amount</span>
            <span className="hidden xl:block xl:pl-6">Transaction</span>
          </div>
        }
        row={(p) => (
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
            <p className="absolute right-0 top-5 leading-6 text-ink tnum md:static md:text-right">{formatMoney(p.amount, p.currency)}</p>
            <div className="mt-2 min-w-0 md:col-span-full xl:col-span-1 xl:mt-0 xl:pl-6">
              <CopyText value={p.transactionId} label="transaction ID" />
              {p.failureReason && <p className="mt-1 text-sm text-danger wrap-break-word">{p.failureReason}</p>}
            </div>
          </div>
        )}
      />
    </>
  );
}
