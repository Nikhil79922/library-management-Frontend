"use client";

import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useOnHide } from "@/app/(auth)/use-on-hide";
import { finesApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import type { Fine, FineStatus, PaymentGateway } from "@/lib/api/types";
import { queryKeys, useMyFineSummary } from "@/lib/hooks";
import { fromOrder, usePendingPayments } from "@/lib/pending-payment";
import { cn, formatDate, formatMoney, plural } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/misc";
import { RollingNumber } from "@/components/motion/rolling-number";
import { FilterTabs, Listing } from "@/components/library/listing";
import { FINE_TYPE, FineBadge } from "@/components/library/status";
import { GatewayDialog, PendingNotice, useLeaveForPayment } from "@/components/member/payment";
import { Section } from "@/components/member/section";

type Tab = "ALL" | FineStatus;

const TABS: ReadonlyArray<{ value: Tab; label: string }> = [
  { value: "ALL", label: "All" },
  { value: "PENDING", label: "To pay" },
  { value: "PAID", label: "Paid" },
  { value: "WAIVED", label: "Waived" },
];

const EMPTY: Record<Tab, { title: string; description?: string }> = {
  ALL: { title: "No fines", description: "Late, damaged and lost books are charged here. You don’t have any." },
  PENDING: { title: "Nothing to pay" },
  PAID: { title: "No fines paid yet" },
  WAIVED: { title: "No fines waived" },
};

const SETTLED_BY = { ADMIN_DESK: "at the desk", ONLINE_PAYMENT: "online", ADMIN_WAIVER: "by the library" } as const;

/** Everything owed, or just the chosen fines. */
type Paying = { what: "all" } | { what: "chosen"; ids: number[] };

const UNSAFE_PAGE = "The payment page’s address isn’t secure, so it wasn’t opened. Ask at the library desk.";

export function Fines() {
  const queryClient = useQueryClient();
  const summary = useMyFineSummary();
  const { save } = usePendingPayments();
  const { leaving, leave } = useLeaveForPayment();

  const [tab, setTab] = useState<Tab>("ALL");
  const [page, setPage] = useState(0);
  /** Chosen fines and their amounts, so a selection survives paging. */
  const [chosen, setChosen] = useState<ReadonlyMap<number, number>>(new Map());
  const [paying, setPaying] = useState<Paying | null>(null);

  const list = useQuery({
    queryKey: [...queryKeys.fines, "me", "list", tab, page],
    queryFn: () => finesApi.mine(tab === "ALL" ? undefined : tab, { page, size: 10, sort: "createdAt,desc" }),
    placeholderData: keepPreviousData,
  });

  const pay = useMutation({
    mutationFn: async ({ target, gateway }: { target: Paying; gateway: PaymentGateway }) => {
      const order = await finesApi.pay(
        target.what === "all" ? { paymentGateway: gateway, payAllPending: true } : { paymentGateway: gateway, fineIds: target.ids },
      );
      save(fromOrder({ kind: "fine" }, order));
      if (!leave(order.paymentUrl)) throw new Error(UNSAFE_PAGE);
    },
    // Someone may have settled a fine at the desk since this list loaded.
    onError: () => void queryClient.invalidateQueries({ queryKey: queryKeys.fines }),
  });

  useOnHide(() => {
    setPaying(null);
    setChosen(new Map());
    pay.reset();
  });

  const toggle = (fine: Fine) =>
    setChosen((prev) => {
      const next = new Map(prev);
      if (!next.delete(fine.id)) next.set(fine.id, fine.amount);
      return next;
    });
  const start = (target: Paying) => {
    pay.reset();
    setPaying(target);
  };

  const total = summary.data?.totalPending ?? 0;
  const count = summary.data?.pendingCount ?? 0;
  const chosenTotal = [...chosen.values()].reduce((a, b) => a + b, 0);

  // "You have nothing to pay" says it already; an empty history under it would only repeat it.
  const neverFined = tab === "ALL" && list.data?.totalElements === 0;

  return (
    <>
      <PageHeader title="Fines" description="A late book costs ₹5 for each day, up to ₹500. The desk sets the charge for a damaged or lost one." />
      <PendingNotice kind="fine" className="mb-12" />

      <section aria-label="What you owe" className="pb-16 sm:pb-24">
        {summary.isPending ? (
          <div className="skeleton h-[clamp(4rem,15vw,13rem)] w-2/3" />
        ) : summary.isError ? (
          <div className="flex flex-wrap items-center justify-between gap-4 py-6">
            <p className="text-muted">What you owe couldn’t load. {errorMessage(summary.error)}</p>
            <Button variant="secondary" onClick={() => void summary.refetch()}>
              Try again
            </Button>
          </div>
        ) : count === 0 ? (
          <p className="max-w-[12ch] font-display text-[clamp(3rem,8vw,7.5rem)] leading-[0.95] text-ink sm:max-w-none">You have nothing to pay.</p>
        ) : (
          <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-8">
            <div className="min-w-0">
              <p className="font-display text-[clamp(4rem,16vw,14rem)] leading-none text-ink">
                <RollingNumber value={formatMoney(total)} />
              </p>
              <p className="mt-4 max-w-[46ch] animate-rise text-lg leading-relaxed text-muted [animation-delay:300ms]">
                {plural(count, "fine")} to pay. You can’t borrow or renew books until {count === 1 ? "it’s paid" : "they’re all paid"}.
              </p>
            </div>
            <Button size="lg" className="w-full sm:mb-2 sm:w-auto" onClick={() => start({ what: "all" })}>
              {count === 1 ? "Pay now" : "Pay all"}
            </Button>
          </div>
        )}
      </section>

      {!neverFined && (
        <Section id="fines-heading" title="Every fine">
          <FilterTabs
            id="fines"
            label="Show fines"
            value={tab}
            options={TABS}
            onChange={(t) => {
              setTab(t);
              setPage(0);
            }}
          />
          <Listing
            query={list}
            scope={tab}
            noun={["fine", "fines"]}
            onPageChange={setPage}
            empty={EMPTY[tab]}
            row={(fine) => <FineRow fine={fine} chosen={chosen.has(fine.id)} onToggle={count > 1 ? () => toggle(fine) : undefined} />}
          />
        </Section>
      )}

      {chosen.size > 0 && (
        <div className="sticky bottom-4 z-30 mt-8 flex animate-rise flex-wrap items-center justify-between gap-x-8 gap-y-3 border border-rule-strong bg-surface px-5 py-4 shadow-pop sm:px-7">
          <p className="flex items-baseline gap-4 text-muted" role="status">
            <span className="font-display text-3xl leading-none text-ink tnum">{formatMoney(chosenTotal)}</span>
            {plural(chosen.size, "fine")} chosen
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => setChosen(new Map())}>
              Clear
            </Button>
            <Button onClick={() => start({ what: "chosen", ids: [...chosen.keys()] })}>Pay chosen</Button>
          </div>
        </div>
      )}

      <GatewayDialog
        open={paying !== null}
        onOpenChange={(o) => !o && setPaying(null)}
        title={paying?.what === "chosen" && paying.ids.length < count ? (paying.ids.length === 1 ? "Pay this fine" : `Pay ${paying.ids.length} fines`) : count === 1 ? "Pay your fine" : "Pay all your fines"}
        amount={paying?.what === "chosen" ? chosenTotal : total}
        busy={pay.isPending || leaving}
        error={pay.error ? errorMessage(pay.error) : null}
        onPay={(gateway) => paying && pay.mutate({ target: paying, gateway })}
      />
    </>
  );
}

function FineRow({ fine, chosen, onToggle }: { fine: Fine; chosen: boolean; onToggle?: () => void }) {
  const selectable = fine.status === "PENDING" && !!onToggle;
  const Row = selectable ? "label" : "div";
  return (
    <Row className={cn("flex items-start gap-4 py-6 sm:gap-6 md:items-center", selectable && "group cursor-pointer")}>
      {onToggle && (
        <span className="relative mt-1 size-5 shrink-0 md:mt-0">
          {selectable && (
            <>
              <input
                type="checkbox"
                checked={chosen}
                onChange={onToggle}
                aria-label={`Choose the ${formatMoney(fine.amount)} fine for ${fine.bookTitle}`}
                className="peer size-5 cursor-pointer appearance-none border border-rule-strong transition-colors duration-200 checked:border-accent checked:bg-accent group-hover:border-accent"
              />
              <Check aria-hidden="true" strokeWidth={2.5} className="pointer-events-none absolute inset-0 m-auto hidden size-3.5 text-on-accent peer-checked:block peer-checked:animate-check-in" />
            </>
          )}
        </span>
      )}
      <span className="grid min-w-0 flex-1 gap-x-8 gap-y-3 md:grid-cols-[minmax(0,1fr)_12rem] md:items-center">
        <span className="min-w-0">
          <span className={cn("block font-display text-[1.375rem] leading-tight wrap-break-word sm:text-2xl", fine.status === "PENDING" ? "text-ink" : "text-ink-soft")}>
            {fine.bookTitle}
          </span>
          <span className="mt-1 block text-sm text-muted wrap-break-word">
            {FINE_TYPE[fine.type]}, {formatDate(fine.createdAt)}
          </span>
          {fine.reason && <span className="mt-0.5 block text-sm text-muted wrap-break-word">{fine.reason}</span>}
        </span>
        <span>
          <FineBadge status={fine.status} />
          {fine.settledDate && (
            <span className="mt-1.5 block text-sm text-muted">
              {formatDate(fine.settledDate)}
              {fine.settlementSource && `, ${SETTLED_BY[fine.settlementSource]}`}
            </span>
          )}
        </span>
      </span>
      <span className={cn("shrink-0 text-right font-display text-3xl leading-none tnum sm:w-32 sm:text-4xl", fine.status === "PENDING" ? "text-ink" : "text-muted")}>
        {formatMoney(fine.amount)}
      </span>
    </Row>
  );
}
