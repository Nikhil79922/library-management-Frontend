"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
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
import { Badge, EmptyState, PageHeader } from "@/components/ui/misc";
import { RollingNumber } from "@/components/motion/rolling-number";
import { GatewayDialog, PendingNotice, useLeaveForPayment } from "@/components/member/payment";
import { Ledger, Section } from "@/components/member/section";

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
      <PendingNotice kind="membership" onRetry={retry} className="mb-14" />

      {subscription.isPending ? (
        <div className="skeleton mb-24 h-[clamp(6rem,18vw,15rem)] w-1/2" role="status" aria-label="Loading your membership" />
      ) : subscription.isError ? (
        <div className="mb-16 flex flex-wrap items-center justify-between gap-4 border-b border-rule pb-8">
          <p className="text-muted">Your membership couldn’t load. {errorMessage(subscription.error)}</p>
          <Button variant="secondary" onClick={() => void subscription.refetch()}>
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

function Current({ sub }: { sub: Subscription }) {
  const [cancelling, setCancelling] = useState(false);
  useOnHide(() => setCancelling(false));
  const days = sub.daysRemaining ?? 0;

  return (
    <section aria-label="Your membership" className="mb-24 grid gap-x-20 gap-y-12 sm:mb-36 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-end">
      <div className="min-w-0">
        <h2 className="font-display text-4xl leading-none text-accent wrap-break-word sm:text-6xl">{sub.planName}</h2>
        {!sub.valid ? (
          <p className="mt-6 font-display text-[clamp(3rem,9vw,8rem)] leading-[0.95] text-ink">{sub.endTime ? `Ended ${formatDate(sub.endTime)}` : "Not active"}</p>
        ) : days > 0 ? (
          <p className="mt-8 flex flex-wrap items-baseline gap-x-5 text-ink">
            <span className="-ml-[0.05em] font-display text-[clamp(7rem,22vw,19rem)] leading-[0.8]">
              <RollingNumber value={String(days)} />
            </span>
            <span className="font-display text-3xl text-muted sm:text-5xl">{days === 1 ? "day left" : "days left"}</span>
          </p>
        ) : (
          <p className="mt-6 font-display text-[clamp(3.5rem,10vw,9rem)] leading-[0.95] text-ink">Ends within a day</p>
        )}
      </div>

      <div>
        <Ledger
          rows={[
            ["Started", formatDate(sub.startTime)],
            [sub.expired ? "Ended" : "Ends", formatDate(sub.endTime)],
            ["Books at a time", sub.maxBooksAllowed],
            ["Longest loan", plural(sub.maxDaysPerBook, "day")],
            ["Price", formatMoney(sub.price, sub.currency)],
          ]}
        />
        {sub.valid && (
          <Button variant="quiet-danger" className="-ml-4 mt-4 sm:-ml-5" onClick={() => setCancelling(true)}>
            Cancel membership
          </Button>
        )}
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
          <p className="leading-relaxed text-ink-soft">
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
      {current && <p className="-mt-3 mb-8 max-w-[60ch] text-muted sm:-mt-5">You can be on one plan at a time. Choose another when {current.planName} ends.</p>}
      {plans.isPending || !ready ? (
        <div className="border-t border-rule" role="status" aria-label="Loading plans">
          {[0, 1, 2].map((i) => (
            <div key={i} className="border-b border-rule py-8">
              <div className="skeleton h-14 w-1/2" />
            </div>
          ))}
        </div>
      ) : plans.isError ? (
        <EmptyState
          title="Plans couldn’t load"
          description={errorMessage(plans.error)}
          action={
            <Button variant="secondary" onClick={() => void plans.refetch()}>
              Try again
            </Button>
          }
        />
      ) : list.length === 0 ? (
        <EmptyState title="No plans are open right now" description="New plans appear here when the library opens them." />
      ) : (
        <ul className="border-t border-rule">
          {list.map((p, i) => (
            <li key={p.id} className="animate-rise border-b border-rule" style={{ animationDelay: `${i * 80}ms` }}>
              <PlanRow plan={p} onChoose={current ? undefined : () => onChoose(p)} />
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** When a plan can be chosen, the whole row is the button. */
function PlanRow({ plan: p, onChoose }: { plan: SubscriptionPlan; onChoose?: () => void }) {
  const soft = cn("text-muted", onChoose && "transition-colors duration-300 group-hover:text-on-accent group-focus-visible:text-on-accent");
  const slide = onChoose && "transition-[color,translate] duration-500 ease-expo sm:group-hover:translate-x-6 sm:group-focus-visible:translate-x-6";
  const slideBack = onChoose && "transition-[color,translate] duration-500 ease-expo sm:group-hover:-translate-x-6 sm:group-focus-visible:-translate-x-6";
  const grid = "grid w-full gap-x-10 gap-y-4 text-left sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end lg:grid-cols-[minmax(0,1.6fr)_minmax(0,0.7fr)_12rem]";

  const body = (
    <>
      <span className={cn("min-w-0", slide)}>
        <span className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <span className={cn("font-display leading-none wrap-break-word", onChoose ? "text-5xl sm:text-7xl" : "text-4xl")}>{p.name}</span>
          {p.badgeText && <Badge tone="accent">{p.badgeText}</Badge>}
        </span>
        {p.description && <span className={cn("mt-3 block max-w-[52ch] leading-relaxed wrap-break-word", soft)}>{p.description}</span>}
      </span>
      <span className={cn("sm:col-start-1 lg:col-start-2", soft, slide)}>
        {plural(p.maxBooksAllowed, "book")} at a time
        <span className="block">Up to {plural(p.maxDaysPerBook, "day")} each</span>
      </span>
      <span className={cn("sm:col-start-2 sm:row-span-2 sm:row-start-1 sm:text-right lg:col-start-3 lg:row-span-1", slideBack)}>
        <span className={cn("block font-display leading-none tnum", onChoose ? "text-4xl sm:text-6xl" : "text-3xl")}>{formatMoney(p.price, p.currency)}</span>
        <span className={cn("mt-1.5 block", soft)}>for {plural(p.durationDays, "day")}</span>
        {onChoose && <span className="caps mt-5 inline-block border-b border-current pb-1">Choose {p.name}</span>}
      </span>
    </>
  );

  if (!onChoose) return <div className={cn(grid, "py-7")}>{body}</div>;
  return (
    <button
      type="button"
      onClick={onChoose}
      className={cn(
        grid,
        "group relative isolate overflow-hidden py-9 text-ink transition-colors duration-500 ease-expo before:absolute before:inset-0 before:-z-10 before:origin-bottom before:scale-y-0 before:bg-accent before:transition-[scale] before:duration-500 before:ease-[cubic-bezier(0.16,1,0.3,1)] hover:text-on-accent hover:before:scale-y-100 focus-visible:text-on-accent focus-visible:before:scale-y-100",
      )}
    >
      {body}
    </button>
  );
}
