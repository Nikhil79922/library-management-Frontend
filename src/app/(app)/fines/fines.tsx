"use client";

import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CircleCheck } from "lucide-react";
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
import { ListCard, cardRow, cardTabs } from "@/components/member/list-card";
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
      <PendingNotice kind="fine" className="mb-6" />

      <section aria-label="What you owe" className="mb-10 rounded-lg border border-rule bg-surface shadow-card sm:mb-12">
        {summary.isPending ? (
          <div className="p-5 sm:p-6">
            <div className="skeleton h-4 w-24 rounded" />
            <div className="skeleton mt-3 h-9 w-40 rounded" />
          </div>
        ) : summary.isError ? (
          <div className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
            <p className="text-sm text-muted">What you owe couldn’t load. {errorMessage(summary.error)}</p>
            <Button variant="secondary" size="sm" onClick={() => void summary.refetch()}>
              Try again
            </Button>
          </div>
        ) : count === 0 ? (
          <div className="flex items-center gap-4 p-5 sm:p-6">
            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-ok-soft text-ok">
              <CircleCheck className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="animate-rise text-lg font-semibold text-ink [animation-duration:450ms]">You have nothing to pay.</p>
              <p className="text-sm text-muted">Charges for late, damaged or lost books appear here.</p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8 sm:p-6">
            <div className="min-w-0">
              <p className="text-[0.8125rem] font-medium text-muted">Outstanding</p>
              <p className="mt-1 text-3xl font-semibold leading-9 tracking-tight text-ink">
                <RollingNumber value={formatMoney(total)} />
              </p>
              <p className="mt-2 max-w-[60ch] text-sm leading-6 text-ink-soft">
                {plural(count, "fine")} to pay. You can’t borrow or renew books until {count === 1 ? "it’s paid" : "they’re all paid"}.
              </p>
              {underway.length > 0 && (
                <p className="mt-1 max-w-[60ch] text-sm leading-6 text-muted">
                  {underway.some((f) => f.paymentStatus === "PROCESSING")
                    ? "Your bank is still confirming a payment."
                    : `You’ve started a payment. If you don’t finish it, you can pay again after ${policy.paymentMinutes} minutes.`}
                </p>
              )}
            </div>
            {underway.length < count && (
              <Button size="lg" className="w-full shrink-0 sm:w-auto" onClick={startAll}>
                {count === 1 ? "Pay now" : underway.length > 0 ? "Pay the rest" : "Pay all"}
              </Button>
            )}
          </div>
        )}
      </section>

      {!neverFined && (
        <Section id="fines-heading" title="Every fine">
          <ListCard
            tabs={
              <FilterTabs
                id="fines"
                label="Show fines"
                value={tab}
                options={TABS}
                className={cardTabs}
                onChange={(t) => {
                  setTab(t);
                  setPage(0);
                }}
              />
            }
          >
            <Listing
              query={list}
              scope={tab}
              noun={["fine", "fines"]}
              onPageChange={setPage}
              empty={EMPTY[tab]}
              row={(fine) => <FineRow fine={fine} chosen={chosen.has(fine.id)} onToggle={count > 1 ? () => toggle(fine) : undefined} onHistory={() => setHistory(fine)} />}
            />
          </ListCard>
        </Section>
      )}

      {chosen.size > 0 && (
        <div className="sticky bottom-4 z-30 mt-4 flex animate-rise flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-lg border border-rule-strong bg-surface px-4 py-3 shadow-pop [animation-duration:400ms] sm:px-5">
          <p className="flex items-baseline gap-3 text-sm text-muted" role="status">
            <span className="text-xl font-semibold text-ink tnum">{formatMoney(chosenTotal)}</span>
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
    <div className={cn("py-3.5 transition-colors", cardRow, chosen ? "bg-accent-soft/60" : selectable && "hover:bg-sunk/40")}>
      <Row className={cn("flex items-start gap-3 sm:gap-4 md:items-center", selectable && "group cursor-pointer")}>
        {onToggle && (
          <span className="relative mt-0.5 size-4 shrink-0 md:mt-0">
            {selectable && (
              <>
                <input
                  type="checkbox"
                  checked={chosen}
                  onChange={onToggle}
                  aria-label={`Choose the ${formatMoney(fine.outstandingAmount)} fine for ${fine.bookTitle}`}
                  className="peer size-4 cursor-pointer appearance-none rounded-[4px] border border-rule-strong bg-surface shadow-card transition-colors duration-150 checked:border-accent checked:bg-accent group-hover:border-accent"
                />
                <Check aria-hidden="true" strokeWidth={3} className="pointer-events-none absolute inset-0 m-auto hidden size-3 text-on-accent peer-checked:block peer-checked:animate-check-in" />
              </>
            )}
          </span>
        )}
        <span className="grid min-w-0 flex-1 gap-x-6 gap-y-1.5 md:grid-cols-[minmax(0,1fr)_13rem] md:items-center">
          <span className="min-w-0">
            <span className={cn("block text-sm font-medium wrap-break-word", pending ? "text-ink" : "text-ink-soft")}>{fine.bookTitle}</span>
            <span className="block text-[0.8125rem] text-muted wrap-break-word">
              {FINE_TYPE[fine.type]}, {formatDate(fine.createdAt)}
            </span>
            {fine.reason && <span className="block text-[0.8125rem] text-muted wrap-break-word">{fine.reason}</span>}
          </span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 md:block">
            <FineBadge status={fine.status} />
            {payingOnline(fine) && <span className="block text-[0.8125rem] text-warn md:mt-1">Payment in progress</span>}
            {fine.settledDate && (
              <span className="block text-[0.8125rem] text-muted md:mt-1">
                {formatDate(fine.settledDate)}
                {fine.settlementSource && `, ${SETTLED_BY[fine.settlementSource]}`}
              </span>
            )}
          </span>
        </span>
        <span className="shrink-0 text-right sm:w-32">
          <span className={cn("block text-[0.9375rem] font-semibold tnum", pending ? "text-ink" : "text-muted")}>
            {formatMoney(pending ? fine.outstandingAmount : fine.amount)}
          </span>
          {note && <span className="block text-[0.8125rem] text-muted tnum">{note}</span>}
        </span>
      </Row>
      {hasHistory(fine) && (
        <button
          type="button"
          aria-label={`Payment history: ${fine.bookTitle}`}
          onClick={onHistory}
          className={cn("tap mt-1.5 text-[0.8125rem] font-medium text-accent transition-colors hover:text-accent-hover hover:underline underline-offset-4", onToggle && "ml-7 sm:ml-8")}
        >
          Payment history
        </button>
      )}
    </div>
  );
}
