"use client";

import { useCallback, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CreditCard, LockKeyhole } from "lucide-react";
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
          {/* The sum, first and plainly: what this is about before anything is asked. */}
          {amount !== undefined && (
            <div className="mb-6 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-rule pb-5">
              <span className="text-sm text-muted">Amount due</span>
              <span className="font-heading text-[2rem] font-semibold leading-none tracking-[-0.015em] text-ink tnum">{formatMoney(amount, currency)}</span>
            </div>
          )}

          <fieldset disabled={busy}>
            <legend className="text-sm font-medium text-ink">Pay with</legend>
            <div className="mt-2.5 grid gap-2">
              {GATEWAYS.map((g) => (
                <label
                  key={g.value}
                  className="group flex min-h-14 cursor-pointer items-center gap-3.5 rounded-lg border border-rule-strong bg-surface px-4 py-3 transition-[border-color,background-color,box-shadow] duration-150 hover:bg-sunk/50 has-checked:border-accent has-checked:bg-accent-soft/50 has-checked:shadow-[0_0_0_1px_var(--accent)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
                >
                  <input
                    type="radio"
                    name="gateway"
                    value={g.value}
                    checked={gateway === g.value}
                    onChange={() => setGateway(g.value)}
                    className="size-4 shrink-0 cursor-pointer appearance-none rounded-full border border-rule-strong bg-surface transition-[border-width,border-color] duration-150 checked:border-[5px] checked:border-accent focus-visible:outline-none"
                  />
                  <span className="min-w-0">
                    <span className="block text-[0.9375rem] font-medium text-ink">{GATEWAY[g.value]}</span>
                    <span className="block text-[0.8125rem] text-muted">{g.detail}</span>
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
                  className="tap text-sm font-medium text-accent underline-offset-4 transition-colors hover:text-accent-hover hover:underline"
                >
                  Pay only part of it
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

          <p className="mt-5 flex items-start gap-2.5 text-[0.8125rem] leading-5 text-muted">
            <LockKeyhole className="mt-0.5 size-4 shrink-0 text-ink-soft" aria-hidden="true" />
            <span>
              You’ll leave for {GATEWAY[gateway]}’s payment page and come back here afterwards. Finish within {plural(paymentMinutes, "minute")}, or the
              payment is cancelled.
            </span>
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
      className={cn(
        "flex animate-rise flex-wrap items-center justify-between gap-x-8 gap-y-4 rounded-lg border border-accent/30 bg-accent-soft px-4 py-4 [animation-duration:450ms] sm:px-5",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 basis-72 items-start gap-3">
        <CreditCard className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-[0.9375rem] font-semibold text-ink">You haven’t finished paying for {what}</p>
          <p className="mt-0.5 text-sm text-ink-soft">
            {canContinue
              ? `${record.amount === undefined ? "The payment page" : `The ${formatMoney(record.amount, record.currency)} payment page`} stays open for ${plural(minutesLeft(record), "more minute")}.`
              : "The payment page didn’t open, and nothing has been charged."}
          </p>
        </div>
      </div>
      <Button loading={leaving} onClick={() => (canContinue ? leave(record.paymentUrl) : onRetry?.(record))}>
        Continue payment
      </Button>
    </aside>
  );
}
