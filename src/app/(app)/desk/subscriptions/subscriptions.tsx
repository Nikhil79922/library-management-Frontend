"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { MemberLink, useMembersById } from "@/components/desk/members";
import { SubscriptionState } from "@/components/desk/subscription-state";
import { DESK_PAGE_SIZE, useClampPage, useListParams } from "@/components/desk/use-list-params";
import { Listing } from "@/components/library/listing";
import { PageHeader } from "@/components/ui/misc";
import { subscriptionsApi } from "@/lib/api/endpoints";
import { queryKeys } from "@/lib/query-config";
import { cn, formatDate, formatMoney, plural } from "@/lib/utils";

const grid =
  "md:grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.1fr)_7.5rem_minmax(0,1fr)_5.5rem] md:items-start md:gap-x-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_9rem_8rem_8rem_7rem_7rem]";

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
      <Listing
        query={query}
        noun={["subscription", "subscriptions"]}
        empty={{ title: "No subscriptions yet", description: "Memberships show up here as members choose a plan." }}
        onPageChange={(p) => list.goTo(p)}
        header={
          <div className={grid}>
            <span>Member</span>
            <span>Plan</span>
            <span>Status</span>
            <span className="xl:hidden">Dates</span>
            <span className="hidden xl:block">Started</span>
            <span className="hidden xl:block">Ends</span>
            <span className="hidden text-right xl:block">Time left</span>
            <span className="text-right">Price</span>
          </div>
        }
        row={(s) => {
          const left = s.valid && s.daysRemaining != null ? (s.daysRemaining === 0 ? "Under a day" : plural(s.daysRemaining, "day")) : null;
          return (
            <div className={cn("relative py-5", grid)}>
              <MemberLink id={s.userId} member={members.get(s.userId)} className="pr-20 md:pr-0" />
              <div className="min-w-0 text-sm leading-6 md:text-base">
                <p className="text-ink-soft wrap-break-word">{s.planName}</p>
                <p className="text-sm text-muted wrap-break-word">{s.planCode}</p>
              </div>
              <div className="mt-3 md:mt-0">
                <SubscriptionState subscription={s} />
              </div>
              <div className="mt-2 text-sm leading-6 text-ink-soft tnum md:mt-0 xl:hidden">
                {s.startTime ? (
                  <p>
                    {formatDate(s.startTime)} to {formatDate(s.endTime)}
                  </p>
                ) : (
                  <p className="text-muted">Not started</p>
                )}
                {left && <p className="text-muted">{left} left</p>}
              </div>
              <p className="hidden text-sm leading-6 text-ink-soft tnum xl:block">
                {s.startTime ? formatDate(s.startTime) : <span className="text-muted">Not started</span>}
              </p>
              <p className="hidden text-sm leading-6 text-ink-soft tnum xl:block">{formatDate(s.endTime)}</p>
              <p className="hidden text-right text-sm leading-6 text-ink-soft tnum xl:block">{left ?? "—"}</p>
              <p className="absolute right-0 top-5 leading-6 text-ink tnum pointer-coarse:leading-11 md:static md:text-right md:pointer-coarse:leading-6">
                {formatMoney(s.price, s.currency)}
              </p>
              {s.cancellationReason && (
                <p className="mt-2 text-sm text-muted wrap-break-word md:col-span-full">Reason for cancelling: {s.cancellationReason}</p>
              )}
            </div>
          );
        }}
      />
    </>
  );
}
