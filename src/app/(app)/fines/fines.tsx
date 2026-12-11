"use client";

import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useOnHide } from "@/app/(auth)/use-on-hide";
import { finesApi } from "@/lib/api/endpoints";
import { payingOnline } from "@/lib/amounts";
import { errorMessage } from "@/lib/api/client";
import type { Fine, FineStatus, PaymentGateway } from "@/lib/api/types";
import { queryKeys, useFinePolicy, useMyFineSummary } from "@/lib/hooks";
import { fromOrder, usePendingPayments } from "@/lib/pending-payment";
import { cn, formatDate, formatMoney, plural } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { PageHeader } from "@/components/ui/misc";
import { RollingNumber } from "@/components/motion/rolling-number";
import { FilterTabs, Listing } from "@/components/library/listing";
import { FineHistory, hasHistory } from "@/components/library/fine-history";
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

/** Everything owed, or just some of the fines. */
type Paying = { what: "all" } | { what: "chosen"; ids: number[]; total: number };

const UNSAFE_PAGE = "The payment page’s address isn’t secure, so it wasn’t opened. Ask at the library desk.";

export function Fines() {
  const queryClient = useQueryClient();
  const summary = useMyFineSummary();
  const { save } = usePendingPayments();
  const policy = useFinePolicy();
  const { leaving, leave } = useLeaveForPayment();

  const [tab, setTab] = useState<Tab>("ALL");
  const [page, setPage] = useState(0);
  /** Chosen fines and what's owed on each, so a selection survives paging. */
  const [chosen, setChosen] = useState<ReadonlyMap<number, number>>(new Map());
  const [paying, setPaying] = useState<Paying | null>(null);
  const [history, setHistory] = useState<Fine | null>(null);

  const list = useQuery({
    queryKey: [...queryKeys.fines, "me", "list", tab, page],
    queryFn: () => finesApi.mine(tab === "ALL" ? undefined : tab, { page, size: 10, sort: "createdAt,desc" }),
    placeholderData: keepPreviousData,
  });

  // Fines already being paid online can't be paid a second time, so they're left out of "Pay all".
  const toPay = useQuery({
    queryKey: [...queryKeys.fines, "me", "to-pay"],
    queryFn: () => finesApi.mine("PENDING", { page: 0, size: 100, sort: "createdAt,desc" }),
    enabled: (summary.data?.pendingCount ?? 0) > 0,
  });
  const underway = toPay.data?.content.filter(payingOnline) ?? [];

  const pay = useMutation({
    mutationFn: async ({ target, gateway, part }: { target: Paying; gateway: PaymentGateway; part?: number }) => {
      const order = await finesApi.pay({
        paymentGateway: gateway,
        ...(target.what === "all" ? { payAllPending: true as const } : { fineIds: target.ids }),
        amount: part,
      });
      save(fromOrder({ kind: "fine", minutes: policy.paymentMinutes, part: part !== undefined }, order));
      if (!leave(order.paymentUrl)) throw new Error(UNSAFE_PAGE);
    },
    // Someone may have settled a fine at the desk since this list loaded.
    onError: () => void queryClient.invalidateQueries({ queryKey: queryKeys.fines }),
  });

  useOnHide(() => {
    setPaying(null);
    setHistory(null);
    setChosen(new Map());
    pay.reset();
  });

  const toggle = (fine: Fine) =>
    setChosen((prev) => {
      const next = new Map(prev);
      if (!next.delete(fine.id)) next.set(fine.id, fine.outstandingAmount);
      return next;
    });
  const start = (target: Paying) => {
    pay.reset();
    setPaying(target);
  };

  const total = summary.data?.totalPending ?? 0;
  const count = summary.data?.pendingCount ?? 0;
  const chosenTotal = [...chosen.values()].reduce((a, b) => a + b, 0);

  const startAll = () => {
    if (!toPay.data || underway.length === 0) return start({ what: "all" });
    const rest = toPay.data.content.filter((f) => !payingOnline(f));
    start({ what: "chosen", ids: rest.map((f) => f.id), total: rest.reduce((sum, f) => sum + f.outstandingAmount, 0) });
  };

  const owed = paying?.what === "chosen" ? paying.total : total;
  // A part, and what it leaves, each have to be at least ₹1.
  const canPayPart = (paying?.what === "chosen" ? paying.ids.length : count) === 1 && owed >= 2;

  // "You have nothing to pay" says it already; an empty history under it would only repeat it.
  const neverFined = tab === "ALL" && list.data?.totalElements === 0;

  return (
    <>
      <PageHeader title="Fines" description={`A late book costs ${formatMoney(policy.finePerDay)} for each day, up to ${formatMoney(policy.maxOverdueFine)}. The desk sets the charge for a damaged or lost one.`} />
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
              {underway.length > 0 && (
                <p className="mt-2 max-w-[46ch] animate-rise leading-relaxed text-muted">
                  {underway.some((f) => f.paymentStatus === "PROCESSING")
                    ? "Your bank is still confirming a payment."
                    : `You’ve started a payment. If you don’t finish it, you can pay again after ${policy.paymentMinutes} minutes.`}
                </p>
              )}
            </div>
            {underway.length < count && (
              <Button size="lg" className="w-full sm:mb-2 sm:w-auto" onClick={startAll}>
                {count === 1 ? "Pay now" : underway.length > 0 ? "Pay the rest" : "Pay all"}
              </Button>
            )}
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
            row={(fine) => <FineRow fine={fine} chosen={chosen.has(fine.id)} onToggle={count > 1 ? () => toggle(fine) : undefined} onHistory={() => setHistory(fine)} />}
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
            <Button onClick={() => start({ what: "chosen", ids: [...chosen.keys()], total: chosenTotal })}>Pay chosen</Button>
          </div>
        </div>
      )}

      <GatewayDialog
        open={paying !== null}
        onOpenChange={(o) => !o && setPaying(null)}
        title={paying?.what === "chosen" && paying.ids.length < count ? (paying.ids.length === 1 ? "Pay this fine" : `Pay ${paying.ids.length} fines`) : count === 1 ? "Pay your fine" : "Pay all your fines"}
        amount={owed}
        allowPart={canPayPart}
        busy={pay.isPending || leaving}
        error={pay.error ? errorMessage(pay.error) : null}
        onPay={(gateway, part) => paying && pay.mutate({ target: paying, gateway, part })}
      />

      <Dialog open={history !== null} onOpenChange={(o) => !o && setHistory(null)}>
        {history && (
          <DialogContent title="Payment history" description={`${FINE_TYPE[history.type]}, ${history.bookTitle}`}>
            <FineHistory fine={history} load={finesApi.myHistory} />
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

/** What has become of a fine's amount: "₹50 of ₹200 paid", "Refund: ₹200". */
function amountNote(fine: Fine) {
  // A refund can still be on its way, or have failed: the history says which.
  if (fine.refundedAmount > 0) return `Refund: ${formatMoney(fine.refundedAmount)}`;
  if (fine.paidAmount > 0 && fine.status !== "PAID") return `${formatMoney(fine.paidAmount)} of ${formatMoney(fine.amount)} paid`;
  return null;
}

function FineRow({ fine, chosen, onToggle, onHistory }: { fine: Fine; chosen: boolean; onToggle?: () => void; onHistory: () => void }) {
  const pending = fine.status === "PENDING";
  const selectable = pending && !payingOnline(fine) && !!onToggle;
  const Row = selectable ? "label" : "div";
  const note = amountNote(fine);
  return (
    <div className="py-6">
      <Row className={cn("flex items-start gap-4 sm:gap-6 md:items-center", selectable && "group cursor-pointer")}>
        {onToggle && (
          <span className="relative mt-1 size-5 shrink-0 md:mt-0">
            {selectable && (
              <>
                <input
                  type="checkbox"
                  checked={chosen}
                  onChange={onToggle}
                  aria-label={`Choose the ${formatMoney(fine.outstandingAmount)} fine for ${fine.bookTitle}`}
                  className="peer size-5 cursor-pointer appearance-none border border-rule-strong transition-colors duration-200 checked:border-accent checked:bg-accent group-hover:border-accent"
                />
                <Check aria-hidden="true" strokeWidth={2.5} className="pointer-events-none absolute inset-0 m-auto hidden size-3.5 text-on-accent peer-checked:block peer-checked:animate-check-in" />
              </>
            )}
          </span>
        )}
        <span className="grid min-w-0 flex-1 gap-x-8 gap-y-3 md:grid-cols-[minmax(0,1fr)_12rem] md:items-center">
          <span className="min-w-0">
            <span className={cn("block font-display text-[1.375rem] leading-tight wrap-break-word sm:text-2xl", pending ? "text-ink" : "text-ink-soft")}>
              {fine.bookTitle}
            </span>
            <span className="mt-1 block text-sm text-muted wrap-break-word">
              {FINE_TYPE[fine.type]}, {formatDate(fine.createdAt)}
            </span>
            {fine.reason && <span className="mt-0.5 block text-sm text-muted wrap-break-word">{fine.reason}</span>}
          </span>
          <span>
            <FineBadge status={fine.status} />
            {payingOnline(fine) && <span className="mt-1.5 block text-sm text-muted">Payment in progress</span>}
            {fine.settledDate && (
              <span className="mt-1.5 block text-sm text-muted">
                {formatDate(fine.settledDate)}
                {fine.settlementSource && `, ${SETTLED_BY[fine.settlementSource]}`}
              </span>
            )}
          </span>
        </span>
        <span className="shrink-0 text-right sm:w-36">
          <span className={cn("block font-display text-3xl leading-none tnum sm:text-4xl", pending ? "text-ink" : "text-muted")}>
            {formatMoney(pending ? fine.outstandingAmount : fine.amount)}
          </span>
          {note && <span className="mt-1.5 block text-sm text-muted tnum">{note}</span>}
        </span>
      </Row>
      {hasHistory(fine) && (
        <button
          type="button"
          aria-label={`Payment history: ${fine.bookTitle}`}
          onClick={onHistory}
          className={cn("tap group mt-3 text-sm text-ink-soft transition-colors hover:text-ink", onToggle && "ml-9 sm:ml-11")}
        >
          <span className="draw-link">Payment history</span>
        </button>
      )}
    </div>
  );
}
