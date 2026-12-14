"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { useOnHide } from "@/app/(auth)/use-on-hide";
import { paymentsApi, plansApi, subscriptionsApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import type { PaymentGateway, Subscription, SubscriptionPlan } from "@/lib/api/types";
import { queryKeys, useFinePolicy, useMySubscription } from "@/lib/hooks";
import { fromOrder, usePendingPayments, type PendingPayment } from "@/lib/pending-payment";
import { cn, formatDate, formatMoney, plural } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, FormError, Textarea } from "@/components/ui/field";
import { Badge, EmptyState, PageHeader, type Tone } from "@/components/ui/misc";
import { RollingNumber } from "@/components/motion/rolling-number";
import { GatewayDialog, PendingNotice, useLeaveForPayment } from "@/components/member/payment";
import { Facts } from "@/components/member/list-card";
import { Section } from "@/components/member/section";

/** What's being joined: a plan, or (when its payment page never opened) one already reserved. */
interface Joining {
  name: string;
  amount?: number;
  currency?: string;
  planId?: number;
  subscriptionId?: number;
}

const UNSAFE_PAGE = "The payment page’s address isn’t secure, so it wasn’t opened. Ask at the library desk.";

export function Membership() {
  const subscription = useMySubscription();
  const sub = subscription.data ?? null;
  const { membership: reserved, save } = usePendingPayments();
  const { leaving, leave } = useLeaveForPayment();
  const { paymentMinutes } = useFinePolicy();
  const [joining, setJoining] = useState<Joining | null>(null);

  const join = useMutation({
    mutationFn: async ({ target, gateway }: { target: Joining; gateway: PaymentGateway }) => {
      const base = { kind: "membership" as const, planName: target.name };
      let { subscriptionId } = target;
      if (!subscriptionId) {
        subscriptionId = (await subscriptionsApi.subscribe(target.planId!)).id;
        // Saved before there is anything to pay: subscribing again would be refused, so if the payment
        // page can't be created, trying again has to reuse this subscription.
        save({
          ...base,
          subscriptionId,
          amount: target.amount,
          currency: target.currency,
          paymentId: null,
          transactionId: null,
          gateway: null,
          paymentUrl: null,
          createdAt: Date.now(),
        });
        setJoining((j) => j && { ...j, subscriptionId });
      }
      const order = await paymentsApi.forSubscription(subscriptionId, gateway);
      save(fromOrder({ ...base, subscriptionId, minutes: paymentMinutes }, order));
      if (!leave(order.paymentUrl)) throw new Error(UNSAFE_PAGE);
    },
  });

  useOnHide(() => {
    setJoining(null);
    join.reset();
  });

  const choose = (plan: SubscriptionPlan) => {
    join.reset();
    const samePlan = reserved && !reserved.paymentUrl && reserved.planName === plan.name;
    setJoining({
      name: plan.name,
      amount: plan.price,
      currency: plan.currency,
      planId: plan.id,
      subscriptionId: samePlan ? reserved.subscriptionId : undefined,
    });
  };
  const retry = (p: PendingPayment) => {
    join.reset();
    setJoining({ name: p.planName ?? "your plan", amount: p.amount, currency: p.currency, subscriptionId: p.subscriptionId });
  };

  return (
    <>
      <PageHeader title="Membership" description={sub?.valid ? undefined : "You need a plan to borrow. Pay once for a set number of days; nothing renews by itself."} />
      <PendingNotice kind="membership" onRetry={retry} className="mb-6" />

      {subscription.isPending ? (
        <div className="mb-10 rounded-lg border border-rule bg-surface p-5 shadow-card sm:mb-12 sm:p-6" role="status" aria-label="Loading your membership">
          <div className="skeleton h-5 w-32 rounded" />
          <div className="skeleton mt-6 h-9 w-24 rounded" />
          <div className="skeleton mt-4 h-1.5 w-full max-w-sm rounded-full" />
        </div>
      ) : subscription.isError ? (
        <div className="mb-10 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-rule bg-surface px-4 py-4 shadow-card sm:mb-12 sm:px-5">
          <p className="text-sm text-muted">Your membership couldn’t load. {errorMessage(subscription.error)}</p>
          <Button variant="secondary" size="sm" onClick={() => void subscription.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        sub && <Current sub={sub} />
      )}

      <Plans current={sub?.valid ? sub : null} ready={!subscription.isPending} onChoose={choose} />

      <GatewayDialog
        open={joining !== null}
        onOpenChange={(o) => !o && setJoining(null)}
        title={joining ? `Join on ${joining.name}` : "Join"}
        amount={joining?.amount}
        currency={joining?.currency}
        busy={join.isPending || leaving}
        error={join.error ? errorMessage(join.error) : null}
        onPay={(gateway) => joining && join.mutate({ target: joining, gateway })}
      />
    </>
  );
}

function status(sub: Subscription): { label: string; tone: Tone } {
  if (sub.valid) return { label: "Active", tone: "ok" };
  if (sub.cancelledAt) return { label: "Cancelled", tone: "neutral" };
  if (sub.expired) return { label: "Ended", tone: "neutral" };
  return { label: "Not active", tone: "warn" };
}

/** Days from start to end, or the plan's length when the dates aren't known. */
function termDays(sub: Subscription) {
  if (!sub.startTime || !sub.endTime) return sub.durationDays;
  const span = (new Date(sub.endTime).getTime() - new Date(sub.startTime).getTime()) / 86_400_000;
  return Number.isFinite(span) && span > 0 ? Math.round(span) : sub.durationDays;
}

function Current({ sub }: { sub: Subscription }) {
  const [cancelling, setCancelling] = useState(false);
  useOnHide(() => setCancelling(false));
  const days = sub.daysRemaining ?? 0;
  const s = status(sub);
  const term = termDays(sub);
  const used = term > 0 ? Math.min(1, Math.max(0.03, (term - days) / term)) : 1;

  return (
    <section aria-label="Your membership" className="mb-10 overflow-hidden rounded-lg border border-rule bg-surface shadow-card sm:mb-12">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-rule px-4 py-3.5 sm:px-5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="text-lg font-semibold tracking-tight text-ink wrap-break-word">{sub.planName}</h2>
          <Badge tone={s.tone}>{s.label}</Badge>
        </div>
        {sub.valid && (
          <Button variant="quiet-danger" size="sm" className="-mr-2" onClick={() => setCancelling(true)}>
            Cancel membership
          </Button>
        )}
      </div>

      <div className="grid divide-y divide-rule lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:divide-x lg:divide-y-0">
        <div className="flex flex-col justify-center px-4 py-5 sm:px-5 sm:py-6">
          {!sub.valid ? (
            <p className="text-2xl font-semibold tracking-tight text-ink">{sub.endTime ? `Ended ${formatDate(sub.endTime)}` : "Not active"}</p>
          ) : days > 0 ? (
            <>
              <p className="text-[0.8125rem] font-medium text-muted">Time left</p>
              <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-ink">
                <span className="text-3xl font-semibold leading-9 tracking-tight">
                  <RollingNumber value={String(days)} />
                </span>
                <span className="text-sm text-muted">{days === 1 ? "day left" : "days left"}</span>
              </p>
              <div aria-hidden="true" className="mt-4 h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-sunk">
                <div className="h-full origin-left animate-rule-in rounded-full bg-accent [animation-delay:200ms]" style={{ width: `${used * 100}%` }} />
              </div>
              {term > 0 && (
                <p className="mt-2 text-[0.8125rem] text-muted tnum">
                  Day {Math.max(1, term - days)} of {term}
                </p>
              )}
            </>
          ) : (
            <p className="text-2xl font-semibold tracking-tight text-ink">Ends within a day</p>
          )}
        </div>

        <Facts
          className="py-1"
          rows={[
            ["Started", formatDate(sub.startTime)],
            [sub.expired ? "Ended" : "Ends", formatDate(sub.endTime)],
            ["Books at a time", sub.maxBooksAllowed],
            ["Longest loan", plural(sub.maxDaysPerBook, "day")],
            ["Price", formatMoney(sub.price, sub.currency)],
          ]}
        />
      </div>
      <CancelDialog sub={sub} open={cancelling} onOpenChange={setCancelling} />
    </section>
  );
}

const MAX_REASON = 500;

function CancelDialog({ sub, open, onOpenChange }: { sub: Subscription; open: boolean; onOpenChange: (o: boolean) => void }) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const [missing, setMissing] = useState(false);

  const cancel = useMutation({
    mutationFn: () => subscriptionsApi.cancel(sub.id, reason.trim()),
    onSuccess: () => {
      onOpenChange(false);
      queryClient.setQueryData(queryKeys.mySubscription, null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.subscriptions });
      toast.success("Membership cancelled", { description: "Books you have out are still due back on their dates." });
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (cancel.isPending) return;
        cancel.reset();
        setMissing(false);
        onOpenChange(o);
      }}
    >
      <DialogContent title="Cancel your membership?">
        <form
          className="space-y-5"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!reason.trim()) setMissing(true);
            else cancel.mutate();
          }}
        >
          <p className="text-sm leading-6 text-ink-soft">
            {sub.planName} ends right away, not on {formatDate(sub.endTime)}. You can’t borrow or renew until you join another plan, and books you have
            out are still due back.
          </p>
          <Field
            label="Why are you cancelling?"
            error={missing && !reason.trim() ? "Tell us why before you cancel." : undefined}
            hint={`${reason.length} of ${MAX_REASON} characters`}
          >
            <Textarea value={reason} maxLength={MAX_REASON} onChange={(e) => setReason(e.target.value)} />
          </Field>
          {cancel.error && <FormError message={errorMessage(cancel.error)} />}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" disabled={cancel.isPending} onClick={() => onOpenChange(false)}>
              Keep membership
            </Button>
            <Button type="submit" variant="danger" loading={cancel.isPending}>
              Cancel membership
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Plans({ current, ready, onChoose }: { current: Subscription | null; ready: boolean; onChoose: (plan: SubscriptionPlan) => void }) {
  const plans = useQuery({ queryKey: queryKeys.plans, queryFn: plansApi.available, staleTime: 5 * 60_000 });
  const list = plans.data?.content.filter((p) => p.active && p.id !== current?.planId) ?? [];

  if (current && plans.isSuccess && list.length === 0) return null;

  return (
    <Section id="plans-heading" title={current ? "Other plans" : "Choose a plan"}>
      {current && <p className="-mt-2 mb-4 max-w-[70ch] text-sm text-muted sm:-mt-3 sm:mb-5">You can be on one plan at a time. Choose another when {current.planName} ends.</p>}
      {plans.isPending || !ready ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading plans">
          {[0, 1, 2].map((i) => (
            <div key={i} className="rounded-lg border border-rule bg-surface p-5 shadow-card sm:p-6">
              <div className="skeleton h-5 w-1/3 rounded" />
              <div className="skeleton mt-3 h-4 w-3/4 rounded" />
              <div className="skeleton mt-6 h-9 w-1/2 rounded" />
              <div className="skeleton mt-6 h-4 w-2/3 rounded" />
            </div>
          ))}
        </div>
      ) : plans.isError ? (
        <EmptyState
          className="bg-surface"
          title="Plans couldn’t load"
          description={errorMessage(plans.error)}
          action={
            <Button variant="secondary" onClick={() => void plans.refetch()}>
              Try again
            </Button>
          }
        />
      ) : list.length === 0 ? (
        <EmptyState className="bg-surface" title="No plans are open right now" description="New plans appear here when the library opens them." />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((p, i) => (
            <li key={p.id} className="animate-rise [animation-duration:550ms]" style={{ animationDelay: `${i * 70}ms` }}>
              <PlanCard plan={p} onChoose={current ? undefined : () => onChoose(p)} />
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** A plan as a pricing card. Without onChoose (already on a plan) it only describes. */
function PlanCard({ plan: p, onChoose }: { plan: SubscriptionPlan; onChoose?: () => void }) {
  const featured = p.featured || !!p.badgeText;
  return (
    <div
      className={cn(
        "flex h-full flex-col rounded-lg border bg-surface p-5 shadow-card transition-[border-color,box-shadow] duration-200 sm:p-6",
        featured ? "border-accent shadow-[0_0_0_1px_var(--accent)]" : "border-rule hover:border-rule-strong",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-ink wrap-break-word">{p.name}</h3>
        {p.badgeText && <Badge tone="accent">{p.badgeText}</Badge>}
      </div>
      {p.description && <p className="mt-1.5 text-sm leading-6 text-muted wrap-break-word">{p.description}</p>}
      <p className="mt-5 flex flex-wrap items-baseline gap-x-1.5">
        <span className="text-3xl font-semibold tracking-tight text-ink tnum">{formatMoney(p.price, p.currency)}</span>
        <span className="text-sm text-muted">for {plural(p.durationDays, "day")}</span>
      </p>
      <ul className="mt-5 flex-1 space-y-2.5 border-t border-rule pt-5 text-sm text-ink-soft">
        <li className="flex items-start gap-2.5">
          <Check className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
          {plural(p.maxBooksAllowed, "book")} at a time
        </li>
        <li className="flex items-start gap-2.5">
          <Check className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
          Up to {plural(p.maxDaysPerBook, "day")} each
        </li>
      </ul>
      {onChoose && (
        <Button variant={featured ? "primary" : "secondary"} className="mt-6 w-full" onClick={onChoose}>
          Choose {p.name}
        </Button>
      )}
    </div>
  );
}
