"use client";

import { useCallback, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useOnHide } from "@/app/(auth)/use-on-hide";
import type { PaymentGateway } from "@/lib/api/types";
import { partPaymentProblem } from "@/lib/amounts";
import { queryKeys, useFinePolicy, useMyFineSummary, useMySubscription } from "@/lib/hooks";
import { isSafePaymentUrl, usePendingPayments, type PendingKind, type PendingPayment } from "@/lib/pending-payment";
import { cn, formatMoney, plural } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, FormError, Input } from "@/components/ui/field";
import { GATEWAY } from "@/components/library/status";
import { checkSettled } from "./settlement";

/** Send the browser to the gateway. `leaving` stays true until the page is gone, or returns via the back button. */
export function useLeaveForPayment() {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setLeaving(false);
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);
  useOnHide(() => setLeaving(false));

  const leave = useCallback((url: string | null) => {
    if (!isSafePaymentUrl(url)) return false;
    setLeaving(true);
    window.location.assign(url);
    return true;
  }, []);
  return { leaving, leave };
}

/** Everything a settled payment can change. */
export function useRefreshAfterPayment() {
  const queryClient = useQueryClient();
  return useCallback(() => {
    for (const queryKey of [queryKeys.subscriptions, queryKeys.fines, queryKeys.loans]) void queryClient.invalidateQueries({ queryKey });
  }, [queryClient]);
}

const GATEWAYS: Array<{ value: PaymentGateway; detail: string }> = [
  { value: "RAZORPAY", detail: "Pay on Razorpay’s page" },
  { value: "STRIPE", detail: "Credit and debit cards" },
];

/** Choose where to pay, then leave for that gateway. */
export function GatewayDialog({
  open,
  onOpenChange,
  title,
  description,
  amount,
  currency,
  allowPart,
  busy,
  error,
  onPay,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: React.ReactNode;
  amount: number | undefined;
  currency?: string;
  /** Let them pay only part of the amount. */
  allowPart?: boolean;
  busy: boolean;
  error?: string | null;
  /** `part` is set when they chose to pay less than the whole amount. */
  onPay: (gateway: PaymentGateway, part?: number) => void;
}) {
  const [gateway, setGateway] = useState<PaymentGateway>("RAZORPAY");
  const { paymentMinutes } = useFinePolicy();

  /** What they've typed, or null while they're paying it all. */
  const [part, setPart] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setPart(null);
      setTried(false);
    }
  }
  const partial = allowPart && part !== null && amount !== undefined;
  const problem = partial ? partPaymentProblem(part, amount) : null;
  const paying = partial && !problem ? Number(part) : amount;

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent title={title} description={description}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setTried(true);
            if (!busy && !problem) onPay(gateway, paying !== amount ? paying : undefined);
          }}
        >
          <fieldset disabled={busy}>
            <legend className="text-sm text-muted">Pay with</legend>
            <div className="mt-2 border-t border-rule">
              {GATEWAYS.map((g) => (
                <label key={g.value} className="group flex min-h-16 cursor-pointer items-center gap-4 border-b border-rule py-3">
                  <input
                    type="radio"
                    name="gateway"
                    value={g.value}
                    checked={gateway === g.value}
                    onChange={() => setGateway(g.value)}
                    className="size-5 shrink-0 cursor-pointer appearance-none rounded-full border border-rule-strong transition-[border-width,border-color] duration-200 checked:border-[6px] checked:border-accent"
                  />
                  <span className="min-w-0">
                    <span className={cn("block font-display text-2xl leading-tight transition-colors", gateway === g.value ? "text-ink" : "text-muted group-hover:text-ink")}>
                      {GATEWAY[g.value]}
                    </span>
                    <span className="block text-sm text-muted">{g.detail}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          {allowPart && amount !== undefined && (
            <div className="mt-5">
              {part === null ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPart("")}
                  className="tap group text-sm text-ink-soft transition-colors hover:text-ink"
                >
                  <span className="draw-link">Pay only part of it</span>
                </button>
              ) : (
                <Field
                  label="Amount (₹)"
                  error={tried ? (problem ?? undefined) : undefined}
                  hint={`You owe ${formatMoney(amount)}. You can’t borrow until the rest is paid too.`}
                >
                  <Input inputMode="decimal" autoComplete="off" autoFocus disabled={busy} className="tnum" value={part} onChange={(e) => setPart(e.target.value)} />
                </Field>
              )}
            </div>
          )}

          <p className="mt-5 text-sm leading-relaxed text-muted">
            You’ll leave for {GATEWAY[gateway]}’s payment page and come back here afterwards. Finish within {plural(paymentMinutes, "minute")}, or the
            payment is cancelled.
          </p>
          {error && (
            <div className="mt-4">
              <FormError message={error} />
            </div>
          )}
          <Button type="submit" size="lg" className="mt-6 w-full" loading={busy}>
            {paying === undefined || problem ? "Pay" : `Pay ${formatMoney(paying, currency)}`}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface NoticeProps {
  kind: PendingKind;
  /** When a membership was reserved but its payment page was never created: ask for one again. */
  onRetry?: (p: PendingPayment) => void;
  className?: string;
}

/** Picks up an unfinished payment, and forgets it once the library has been paid. */
export function PendingNotice(props: NoticeProps) {
  const pending = usePendingPayments();
  const record = pending[props.kind];
  return record ? <PendingNoticeBody {...props} record={record} pending={pending} /> : null;
}

function PendingNoticeBody({
  record,
  pending,
  onRetry,
  className,
}: NoticeProps & { record: PendingPayment; pending: ReturnType<typeof usePendingPayments> }) {
  const { leaving, leave } = useLeaveForPayment();
  const refresh = useRefreshAfterPayment();
  const subscription = useMySubscription();
  const fines = useMyFineSummary();
  const { kind, paymentId } = record;
  const { clear, minutesLeft } = pending;

  // Paid in another tab, or the gateway's message landed after the return page gave up waiting.
  const check = useQuery({
    queryKey: ["payment-settled", paymentId],
    queryFn: () => checkSettled(paymentId!, kind),
    enabled: paymentId !== null,
    refetchInterval: 30_000,
    retry: false,
  });
  const done =
    check.data?.settled === true || (kind === "membership" ? subscription.data?.valid === true : fines.data?.pendingCount === 0);

  useEffect(() => {
    if (!done) return;
    clear(kind);
    refresh();
  }, [done, kind, clear, refresh]);

  const canContinue = isSafePaymentUrl(record.paymentUrl);
  if (done || (!canContinue && !onRetry)) return null;

  const what = kind === "fine" ? "your fines" : record.planName ? `your ${record.planName} membership` : "your membership";

  return (
    <aside
      aria-label="Unfinished payment"
      className={cn("flex animate-rise flex-wrap items-center justify-between gap-x-10 gap-y-5 border-y border-accent/50 bg-accent-soft px-5 py-6 sm:px-8", className)}
    >
      <div className="min-w-0 flex-1 basis-72">
        <p className="font-display text-[1.75rem] leading-tight text-ink">You haven’t finished paying for {what}</p>
        <p className="mt-1.5 text-ink-soft">
          {canContinue
            ? `${record.amount === undefined ? "The payment page" : `The ${formatMoney(record.amount, record.currency)} payment page`} stays open for ${plural(minutesLeft(record), "more minute")}.`
            : "The payment page didn’t open, and nothing has been charged."}
        </p>
      </div>
      <Button loading={leaving} onClick={() => (canContinue ? leave(record.paymentUrl) : onRetry?.(record))}>
        Continue payment
      </Button>
    </aside>
  );
}
