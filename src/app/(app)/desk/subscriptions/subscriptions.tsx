"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { MemberLink, useMembersById } from "@/components/desk/members";
import { SubscriptionState } from "@/components/desk/subscription-state";
import { DESK_PAGE_SIZE, useClampPage, useListParams } from "@/components/desk/use-list-params";
import { DataTable, IdCell, TwoLine, type Column } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/misc";
import { subscriptionsApi } from "@/lib/api/endpoints";
import type { Subscription, UserResponse } from "@/lib/api/types";
import { queryKeys } from "@/lib/query-config";
import { formatDate, formatMoney, plural } from "@/lib/utils";

/** Keeps a row's height while the name behind it loads. */
const blank = " ";

function timeLeft(s: Subscription) {
  if (!s.valid || s.daysRemaining == null) return null;
  return s.daysRemaining === 0 ? "Under a day" : plural(s.daysRemaining, "day");
}

function columns(members: Map<number, UserResponse>): Column<Subscription>[] {
  return [
    { key: "id", header: "ID", className: "w-16", cell: (s) => <IdCell id={s.id} /> },
    {
      key: "member",
      header: "Member",
      cell: (s) => {
        const member = members.get(s.userId);
        return (
          <TwoLine
            className="max-w-64"
            primary={<MemberLink id={s.userId} member={member} className="text-ink" truncate />}
            secondary={member?.email ?? blank}
          />
        );
      },
    },
    {
      key: "plan",
      header: "Plan",
      cell: (s) => (
        <TwoLine
          className="max-w-56"
          primary={s.planName}
          secondary={
            <>
              <span className="font-mono text-xs">{s.planCode}</span> · {plural(s.durationDays, "day")}
            </>
          }
        />
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (s) => (
        <div className="max-w-60">
          <SubscriptionState subscription={s} />
          {s.cancellationReason && (
            <p className="mt-0.5 truncate text-[0.8125rem] text-muted" title={s.cancellationReason}>
              Reason for cancelling: {s.cancellationReason}
            </p>
          )}
        </div>
      ),
    },
    {
      key: "start",
      header: "Started",
      className: "whitespace-nowrap",
      cell: (s) => (s.startTime ? <span className="tnum">{formatDate(s.startTime)}</span> : <span className="text-muted">Not started</span>),
    },
    {
      key: "end",
      header: "Ends",
      className: "whitespace-nowrap",
      cell: (s) => {
        const left = timeLeft(s);
        return (
          <div className="tnum">
            <div>{formatDate(s.endTime)}</div>
            {left && <div className="text-[0.8125rem] text-muted">{left} left</div>}
          </div>
        );
      },
    },
    {
      key: "limits",
      header: "Limits",
      className: "whitespace-nowrap",
      cell: (s) => (
        <div className="tnum">
          <div>{plural(s.maxBooksAllowed, "book")}</div>
          <div className="text-[0.8125rem] text-muted">{plural(s.maxDaysPerBook, "day")} each</div>
        </div>
      ),
    },
    {
      key: "price",
      header: "Price",
      align: "right",
      className: "whitespace-nowrap",
      cell: (s) => <span className="font-medium text-ink">{formatMoney(s.price, s.currency)}</span>,
    },
  ];
}

export function Subscriptions() {
  const list = useListParams();
  const page = list.page();
  const q = { page, size: DESK_PAGE_SIZE, sort: "id,desc" };
  const query = useQuery({
    queryKey: [...queryKeys.subscriptions, "desk", q],
    queryFn: () => subscriptionsApi.all(q),
    placeholderData: keepPreviousData,
  });
  useClampPage(query.data, query.isPlaceholderData, page, (p) => list.goTo(p));
  const members = useMembersById((query.data?.content ?? []).map((s) => s.userId));

  return (
    <>
      <PageHeader title="Subscriptions" description="Every membership taken out, newest first. Each keeps the price and limits it was bought with." />
      <DataTable
        query={query}
        caption="Subscriptions, newest first"
        className="relative"
        columns={columns(members)}
        minWidth="min-w-[960px]"
        noun={["subscription", "subscriptions"]}
        empty={{ title: "No subscriptions yet", description: "Memberships show up here as members choose a plan." }}
        onPageChange={(p) => list.goTo(p)}
      />
    </>
  );
}
