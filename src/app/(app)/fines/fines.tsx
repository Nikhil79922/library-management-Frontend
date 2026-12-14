"use client";

import { useEffect, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CircleAlert } from "lucide-react";
import { useOnHide } from "@/app/(auth)/use-on-hide";
import { finesApi } from "@/lib/api/endpoints";
import { payingOnline } from "@/lib/amounts";
import { errorMessage } from "@/lib/api/client";
import type { Fine, FineStatus, PaymentGateway } from "@/lib/api/types";
import { queryKeys, useFinePolicy, useMyFineSummary } from "@/lib/hooks";
import { fromOrder, usePendingPayments } from "@/lib/pending-payment";
import { cn, formatMoney, plural } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { PageHeader } from "@/components/ui/misc";
import { RollingNumber } from "@/components/motion/rolling-number";
import { FilterTabs, Listing } from "@/components/library/listing";
import { FineHistory, hasHistory } from "@/components/library/fine-history";
import { FINE_TYPE, FineBadge } from "@/components/library/status";
import { GatewayDialog, PendingNotice, useLeaveForPayment } from "@/components/member/payment";
import { ListCard, cardRow, cardTabs } from "@/components/member/list-card";
import { dayDate } from "@/components/member/loans";
import { Section, TextLink } from "@/components/member/section";

type Tab = "ALL" | FineStatus;

const EMPTY: Record<Tab, { title: string; description?: string }> = {
  ALL: { title: "No fines", description: "Late, damaged and lost books are charged here. You don’t have any." },
  PENDING: { title: "Nothing to pay" },
  PAID: { title: "No fines paid yet" },
  WAIVED: { title: "No fines waived" },
};

/** The kinds of fine on the bill, in the member's words. */
const BREAKDOWN = [
  ["OVERDUE", "late return", "late returns"],
  ["DAMAGE", "damaged book", "damaged books"],
  ["LOST", "lost book", "lost books"],
] as const;

/** Read after a status badge: "Paid", then "Online on 14 Dec". */
const SETTLED_BY = { ADMIN_DESK: "At the desk", ONLINE_PAYMENT: "Online", ADMIN_WAIVER: "By the library" } as const;

/** Everything owed, or just some of the fines. */
type Paying = { what: "all" } | { what: "chosen"; ids: number[]; total: number };

const UNSAFE_PAGE = "The payment page’s address isn’t secure, so it wasn’t opened. Ask at the library desk.";

/** Whether an element is on screen, between the sticky header and the phone tab bar. */
function useOnScreen() {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { rootMargin: "-64px 0px -80px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [el]);
  return [setEl, el !== null && seen] as const;
}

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
  /** The pay button in the summary: while it's in view, the bar along the bottom isn't needed. */
  const [payButton, payButtonShown] = useOnScreen();

  const list = useQuery({
    queryKey: [...queryKeys.fines, "me", "list", tab, page],
    queryFn: () => finesApi.mine(tab === "ALL" ? undefined : tab, { page, size: 10, sort: "createdAt,desc" }),
    placeholderData: keepPreviousData,
  });

  // Fines already being paid online can't be paid a second time, so they're left out of paying everything.
  const toPay = useQuery({
    queryKey: [...queryKeys.fines, "me", "to-pay"],
    queryFn: () => finesApi.mine("PENDING", { page: 0, size: 100, sort: "createdAt,desc" }),
    enabled: (summary.data?.pendingCount ?? 0) > 0,
  });
  const underway = toPay.data?.content.filter(payingOnline) ?? [];
  const rest = toPay.data?.content.filter((f) => !payingOnline(f)) ?? [];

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
  /** What paying everything comes to: all of it, less any fines already being paid online. */
  const payable = underway.length > 0 ? rest.reduce((sum, f) => sum + f.outstandingAmount, 0) : total;
  // Ticking boxes only helps when there's more than one fine that can still be paid.
  const canChoose = count - underway.length > 1;

  const startAll = () => {
    if (!toPay.data || underway.length === 0) return start({ what: "all" });
    start({ what: "chosen", ids: rest.map((f) => f.id), total: payable });
  };
  const startChosen = () => start({ what: "chosen", ids: [...chosen.keys()], total: chosenTotal });
  const clear = () => setChosen(new Map());

  const owed = paying?.what === "chosen" ? paying.total : total;
  // A part, and what it leaves, each have to be at least ₹1.
  const canPayPart = (paying?.what === "chosen" ? paying.ids.length : count) === 1 && owed >= 2;

  // "You have nothing to pay" says it already; an empty history under it would only repeat it.
  const neverFined = tab === "ALL" && list.data?.totalElements === 0;

  const tabs: ReadonlyArray<{ value: Tab; label: string; count?: number }> = [
    { value: "ALL", label: "All" },
    { value: "PENDING", label: "To pay", count: count > 0 ? count : undefined },
    { value: "PAID", label: "Paid" },
    { value: "WAIVED", label: "Waived" },
  ];

  // What the amount is made of: the fines that can be paid now, by kind, and any already being paid online.
  const kinds = BREAKDOWN.map(([type, one, many]) => {
    const of = rest.filter((f) => f.type === type);
    return { type, label: of.length === 1 ? `1 ${one}` : `${of.length} ${many}`, n: of.length, sum: of.reduce((a, f) => a + f.outstandingAmount, 0) };
  }).filter((k) => k.n > 0);
  const underwayOwed = underway.reduce((a, f) => a + f.outstandingAmount, 0);

  const owedPanel = summary.isPending ? (
    <div className="rounded-xl bg-surface px-5 pb-6 pt-8 shadow-pop ring-1 ring-rule sm:px-6" role="status" aria-label="Loading what you owe">
      <div className="skeleton h-12 w-40 rounded" />
      <div className="skeleton mt-3 h-4 w-24 rounded" />
      <div className="skeleton mt-6 h-11 w-full rounded-md" />
    </div>
  ) : summary.isError ? (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-surface p-5 shadow-card ring-1 ring-rule sm:p-6">
      <p className="text-sm text-muted">What you owe couldn’t load. {errorMessage(summary.error)}</p>
      <Button variant="secondary" size="sm" onClick={() => void summary.refetch()}>
        Try again
      </Button>
    </div>
  ) : count === 0 ? (
    <AllClear never={neverFined} />
  ) : (
    // A bill: paper, a brass rule at its head, the total as large as it will go, what it's made of, and the one way to
    // pay it. From 42rem wide (tablets, or a full-width page) the way to pay sits beside the total.
    <div className="@container relative overflow-hidden rounded-xl bg-surface shadow-pop ring-1 ring-rule">
      <span aria-hidden="true" className="absolute inset-x-5 top-2.5 h-[3px] border-y border-brass/80 sm:inset-x-6" />
      <div className="grid gap-y-6 px-5 pb-5 pt-8 sm:px-6 sm:pb-6 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,19rem)] @2xl:gap-x-10 @2xl:px-8 @2xl:pb-8 @2xl:pt-10">
        <div className="min-w-0">
          <p className="font-heading text-[3.25rem] font-semibold leading-none tracking-[-0.03em] text-ink sm:text-[3.75rem]">
            <RollingNumber value={formatMoney(total)} />
          </p>
          <p className="mt-3 text-sm text-ink-soft">{plural(count, "fine")} to pay</p>

          {toPay.data && (kinds.length > 1 || underway.length > 0) && (
            <dl className="mt-5 border-t border-rule text-sm">
              {kinds.map((k) => (
                <div key={k.type} className="flex items-baseline justify-between gap-4 border-b border-rule py-2.5">
                  <dt className="text-ink-soft">{k.label}</dt>
                  <dd className="font-medium text-ink tnum">{formatMoney(k.sum)}</dd>
                </div>
              ))}
              {underway.length > 0 && (
                <div className="flex items-baseline justify-between gap-4 border-b border-rule py-2.5">
                  <dt className="text-muted">Being paid online</dt>
                  <dd className="text-muted tnum">{formatMoney(underwayOwed)}</dd>
                </div>
              )}
            </dl>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-5 @2xl:pt-1">
          {underway.length > 0 && (
            <p className="text-[0.8125rem] leading-5 text-muted">
              {underway.some((f) => f.paymentStatus === "PROCESSING")
                ? "Your bank is still confirming a payment."
                : `${startedFor(underway.length, count)} If you don’t finish it, you can pay again after ${policy.paymentMinutes} minutes.`}
            </p>
          )}
          {underway.length < count && (
            <div>
              <Button ref={payButton} size="lg" className="w-full" onClick={chosen.size > 0 ? startChosen : startAll}>
                Pay {formatMoney(chosen.size > 0 ? chosenTotal : payable)}
              </Button>
              <div className="mt-3 flex min-h-5 items-start justify-between gap-3">
                <p role="status" className="text-[0.8125rem] leading-5 text-muted">
                  {chosen.size > 0
                    ? `${chosen.size} of ${plural(count, "fine")} chosen`
                    : canChoose
                      ? "To pay only some of them, tick them in the list."
                      : null}
                </p>
                {chosen.size > 0 && (
                  <button
                    type="button"
                    onClick={clear}
                    className="tap shrink-0 text-[0.8125rem] font-medium text-accent underline-offset-4 transition-colors hover:text-accent-hover hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
      <p className="flex gap-2.5 border-t border-warn/20 bg-warn-soft px-5 py-3.5 text-[0.8125rem] leading-5 text-ink-soft sm:px-6 @2xl:px-8">
        <CircleAlert className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden="true" />
        <span>You can’t borrow or renew books until {count === 1 ? "it’s paid" : "they’re all paid"}.</span>
      </p>
    </div>
  );

  return (
    <>
      <PageHeader title="Fines" description={`A late book costs ${formatMoney(policy.finePerDay)} for each day, up to ${formatMoney(policy.maxOverdueFine)}. The desk sets the charge for a damaged or lost one.`} />
      <PendingNotice kind="fine" className="mb-6" />

      {neverFined ? (
        <section aria-label="What you owe" className="max-w-3xl">
          {owedPanel}
        </section>
      ) : (
        <div className="grid items-start gap-12 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-10 xl:grid-cols-[22rem_minmax(0,1fr)] xl:gap-14">
          <Section id="owed-heading" title="What you owe" className="lg:sticky lg:top-[calc(var(--header)+1.5rem)]">
            {owedPanel}
          </Section>

          <Section id="fines-heading" title="Every fine">
            <ListCard
              tabs={
                <FilterTabs
                  id="fines"
                  label="Show fines"
                  value={tab}
                  options={tabs}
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
                row={(fine) => <FineRow fine={fine} chosen={chosen.has(fine.id)} onToggle={canChoose ? () => toggle(fine) : undefined} onHistory={() => setHistory(fine)} />}
              />
            </ListCard>
          </Section>
        </div>
      )}

      {/* Phones and tablets: once the summary has scrolled away, what's chosen and the way to pay it stay in reach. */}
      {chosen.size > 0 && !payButtonShown && (
        <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom)+0.75rem)] z-30 mt-4 flex animate-rise items-center justify-between gap-4 rounded-xl border border-rule-strong bg-surface px-4 py-3 shadow-pop [animation-duration:400ms] short:bottom-[calc(3.25rem+env(safe-area-inset-bottom)+0.75rem)] lg:hidden">
          <p className="min-w-0 text-[0.8125rem] leading-5 text-muted">
            <span className="block text-base font-semibold text-ink tnum">{formatMoney(chosenTotal)}</span>
            {plural(chosen.size, "fine")} chosen
          </p>
          <div className="flex shrink-0 gap-2">
            <Button variant="ghost" onClick={clear}>
              Clear
            </Button>
            <Button onClick={startChosen}>Pay {formatMoney(chosenTotal)}</Button>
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
            <FineHistory fine={history} load={finesApi.myHistory} date={dayDate} />
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

/** Fines already being paid online, and so left out of the amount on the button. */
function startedFor(underway: number, count: number) {
  if (underway >= count) return count === 1 ? "You’ve started paying this fine online." : `You’ve started paying all ${count} fines online.`;
  return underway === 1 ? "You’ve started paying one fine online, so it isn’t included." : `You’ve started paying ${underway} fines online, so they aren’t included.`;
}

/** Nothing owed: the same bill, settled. Calm, and said once. */
function AllClear({ never }: { never: boolean }) {
  return (
    <div className="@container relative overflow-hidden rounded-xl bg-surface shadow-pop ring-1 ring-rule">
      <span aria-hidden="true" className="absolute inset-x-5 top-2.5 h-[3px] border-y border-brass/80 sm:inset-x-6" />
      <div className="flex flex-col gap-5 px-5 pb-6 pt-8 sm:px-6 @2xl:flex-row @2xl:items-center @2xl:gap-10 @2xl:px-10 @2xl:pb-10 @2xl:pt-12">
        <div className="flex shrink-0 items-center gap-4">
          <span className="font-heading text-[3.25rem] font-semibold leading-none tracking-[-0.03em] text-ink tnum sm:text-[3.75rem]">{formatMoney(0)}</span>
          <span className="inline-flex size-12 items-center justify-center rounded-full bg-ok-soft text-ok ring-1 ring-ok/20">
            <Check className="size-6 animate-check-in" strokeWidth={2.5} aria-hidden="true" />
          </span>
        </div>
        <div className="min-w-0 @2xl:border-l @2xl:border-rule @2xl:pl-10">
          <p className="animate-rise font-heading text-[1.375rem] font-semibold leading-tight tracking-[-0.01em] text-ink [animation-duration:500ms]">
            You have nothing to pay.
          </p>
          <p className="mt-2 max-w-[52ch] text-sm leading-6 text-muted">
            {never ? "You’ve never had a fine. " : "Every fine is settled. "}
            If a book comes back late, damaged or lost, the charge will show here.
          </p>
          <TextLink href="/books" className="mt-3">
            Browse the catalogue
          </TextLink>
        </div>
      </div>
    </div>
  );
}

/** What has become of a fine's amount: "₹50 of ₹200 paid", "Refund: ₹200". */
function amountNote(fine: Fine) {
  // A refund can still be on its way, or have failed: the history says which.
  if (fine.refundedAmount > 0) return `Refund: ${formatMoney(fine.refundedAmount)}`;
  if (fine.paidAmount > 0 && fine.status !== "PAID") return `${formatMoney(fine.paidAmount)} of ${formatMoney(fine.amount)} paid`;
  return null;
}

/** How and when a settled fine was settled, read after its badge: "At the desk on 26 Sep". */
function settledNote(fine: Fine) {
  if (fine.status === "PENDING" || !fine.settledDate) return null;
  const how = fine.settlementSource ? SETTLED_BY[fine.settlementSource] : null;
  return how ? `${how} on ${dayDate(fine.settledDate)}` : `On ${dayDate(fine.settledDate)}`;
}

function FineRow({ fine, chosen, onToggle, onHistory }: { fine: Fine; chosen: boolean; onToggle?: () => void; onHistory: () => void }) {
  const pending = fine.status === "PENDING";
  const online = payingOnline(fine);
  const selectable = pending && !online && !!onToggle;
  const Row = selectable ? "label" : "div";
  const note = amountNote(fine);
  const settled = settledNote(fine);
  return (
    <div className={cn("py-4 transition-colors", cardRow, chosen ? "bg-accent-soft/60" : selectable && "hover:bg-sunk/40")}>
      <Row className={cn("flex items-start gap-3 sm:gap-4", selectable && "group cursor-pointer")}>
        {onToggle && (
          <span className="relative mt-0.5 size-[1.125rem] shrink-0">
            {selectable && (
              <>
                <input
                  type="checkbox"
                  checked={chosen}
                  onChange={onToggle}
                  aria-label={`Choose the ${formatMoney(fine.outstandingAmount)} fine for ${fine.bookTitle}`}
                  className="peer size-[1.125rem] cursor-pointer appearance-none rounded-[5px] border border-rule-strong bg-surface shadow-card transition-colors duration-150 checked:border-accent checked:bg-accent group-hover:border-accent"
                />
                <Check aria-hidden="true" strokeWidth={3} className="pointer-events-none absolute inset-0 m-auto hidden size-3 text-on-accent peer-checked:block peer-checked:animate-check-in" />
              </>
            )}
          </span>
        )}
        <span className="grid min-w-0 flex-1 gap-x-6 gap-y-2 @2xl:grid-cols-[minmax(0,1fr)_11rem]">
          <span className="min-w-0">
            <span className={cn("block font-heading text-[0.9375rem] font-semibold leading-snug wrap-break-word", pending ? "text-ink" : "text-ink-soft")}>{fine.bookTitle}</span>
            <span className="mt-0.5 block text-[0.8125rem] text-ink-soft">
              {FINE_TYPE[fine.type]}
              <span className="text-muted">, charged {dayDate(fine.createdAt)}</span>
            </span>
            {fine.reason && <span className="block text-[0.8125rem] text-muted wrap-break-word">{fine.reason}</span>}
          </span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 @2xl:block">
            <FineBadge status={fine.status} />
            {online && <span className="block text-[0.8125rem] font-medium text-warn @2xl:mt-1">Payment in progress</span>}
            {settled && <span className="block text-[0.8125rem] text-muted @2xl:mt-1">{settled}</span>}
          </span>
        </span>
        <span className="shrink-0 text-right @2xl:w-32">
          <span className={cn("block text-base font-semibold tnum", pending ? "text-ink" : "text-muted")}>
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
          className={cn(
            "tap mt-2 text-[0.8125rem] font-medium text-accent underline-offset-4 transition-colors hover:text-accent-hover hover:underline",
            onToggle && "ml-[1.875rem] sm:ml-[2.125rem]",
          )}
        >
          Payment history
        </button>
      )}
    </div>
  );
}
