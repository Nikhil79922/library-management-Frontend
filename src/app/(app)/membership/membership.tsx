"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useOnHide } from "@/app/(auth)/use-on-hide";
import { paymentsApi, plansApi, subscriptionsApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import type { PaymentGateway, Subscription, SubscriptionPlan } from "@/lib/api/types";
import { queryKeys, useFinePolicy, useMySubscription } from "@/lib/hooks";
import { useSession } from "@/lib/auth/use-session";
import { useClientSearchParam } from "@/lib/use-search-param";
import { fromOrder, usePendingPayments, type PendingPayment } from "@/lib/pending-payment";
import { cn, formatDate, formatMoney, plural } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, FormError, Textarea } from "@/components/ui/field";
import { Badge, EmptyState, type Tone } from "@/components/ui/misc";
import { RollingNumber } from "@/components/motion/rolling-number";
import { GatewayDialog, PendingNotice, useLeaveForPayment } from "@/components/member/payment";
import { LibraryCard } from "@/components/member/library-card";
import { ReadingRoomBand } from "@/components/member/reading-room-band";
import { Ledger, Section } from "@/components/member/section";

/** What's being joined: a plan, or (when its payment page never opened) one already reserved. */
interface Joining {
  name: string;
  /** What the plan gives, in a sentence, when it's known. */
  gives?: string;
  amount?: number;
  currency?: string;
  planId?: number;
  subscriptionId?: number;
}

function joiningFor(plan: SubscriptionPlan, subscriptionId?: number): Joining {
  return {
    name: plan.name,
    gives: `${plural(plan.durationDays, "day")} of borrowing, up to ${plural(plan.maxBooksAllowed, "book")} at a time.`,
    amount: plan.price,
    currency: plan.currency,
    planId: plan.id,
    subscriptionId,
  };
}

const UNSAFE_PAGE = "The payment page’s address isn’t secure, so it wasn’t opened. Ask at the library desk.";

export function Membership() {
  const subscription = useMySubscription();
  const sub = subscription.data ?? null;
  const { membership: reserved, save } = usePendingPayments();
  const { leaving, leave } = useLeaveForPayment();
  const { paymentMinutes } = useFinePolicy();
  const [joining, setJoining] = useState<Joining | null>(null);
  /** The ?plan= code already acted on (see below). */
  const [linkSeen, setLinkSeen] = useState<string | null>(null);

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
    setLinkSeen(null);
    join.reset();
  });

  const choose = (plan: SubscriptionPlan) => {
    join.reset();
    const samePlan = reserved && !reserved.paymentUrl && reserved.planName === plan.name;
    setJoining(joiningFor(plan, samePlan ? reserved.subscriptionId : undefined));
  };
  const retry = (p: PendingPayment) => {
    join.reset();
    setJoining({ name: p.planName ?? "your plan", amount: p.amount, currency: p.currency, subscriptionId: p.subscriptionId });
  };

  const valid = sub?.valid === true;
  const ready = !subscription.isPending;

  // A plan chosen before joining (the landing page's "Choose" goes to /register?plan=CODE, which brings the new
  // member here with it) opens straight at that plan's payment, once, unless there's a plan or a payment already.
  const linkedCode = useClientSearchParam("plan");
  const linkedPlans = useQuery({ queryKey: queryKeys.plans, queryFn: plansApi.available, staleTime: 5 * 60_000, enabled: linkedCode !== null });
  if (linkedCode && linkedCode !== linkSeen && ready && linkedPlans.data) {
    setLinkSeen(linkedCode);
    const plan = linkedPlans.data.content.find((p) => p.active && p.planCode === linkedCode);
    if (plan && !valid && !reserved && !joining) setJoining(joiningFor(plan));
  }
  useEffect(() => {
    if (linkSeen && linkSeen === linkedCode) window.history.replaceState(window.history.state, "", window.location.pathname);
  }, [linkSeen, linkedCode]);

  return (
    <>
      {/*
        The reading room again, as on Home: the member's card large on the dark band. With a plan, its facts stand
        across the band's foot; without one, the plans do (from lg), so choosing is the first thing in view.
      */}
      <section aria-labelledby="membership-title" className={cn("relative isolate", valid || !ready ? "pb-16 sm:pb-20" : "pb-14 sm:pb-16 lg:pb-44")}>
        <ReadingRoomBand />
        <div className="grid items-center gap-x-10 gap-y-9 pt-8 sm:pt-12 md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] lg:gap-x-12 lg:pt-14 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] xl:gap-x-20">
          <div className="dark min-w-0">
            <h1 id="membership-title" className="font-heading text-[2.25rem] font-medium leading-[1.05] tracking-[-0.025em] text-ink sm:text-5xl lg:text-[3.5rem]">
              Membership
            </h1>
            {subscription.isPending ? (
              <div role="status" aria-label="Loading your membership" className="mt-6">
                <div className="skeleton h-7 w-40 rounded" />
                <div className="skeleton mt-6 h-12 w-28 rounded" />
                <div className="skeleton mt-5 h-1.5 w-full max-w-md rounded-full" />
              </div>
            ) : subscription.isError ? (
              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3">
                <p className="text-[0.9375rem] text-ink-soft">Your membership couldn’t load. {errorMessage(subscription.error)}</p>
                <Button variant="secondary" size="sm" onClick={() => void subscription.refetch()}>
                  Try again
                </Button>
              </div>
            ) : sub ? (
              <Standing sub={sub} />
            ) : (
              <p className="mt-4 max-w-[46ch] text-base leading-7 text-ink-soft sm:text-lg sm:leading-8">
                You need a plan to borrow. Pay once for a set number of days; nothing renews by itself.
              </p>
            )}
            <PendingNotice kind="membership" onRetry={retry} className="mt-7" />
          </div>
          <MemberCard sub={sub} pending={subscription.isPending} />
        </div>

        {ready && !valid && (
          <h2 id="plans-heading" className="dark mt-12 font-heading text-2xl font-semibold tracking-[-0.015em] text-ink sm:mt-14 sm:text-[1.75rem]">
            Choose a plan
          </h2>
        )}
      </section>

      {ready && !valid && (
        <section aria-labelledby="plans-heading" className="relative z-10 -mt-8 sm:-mt-10 lg:-mt-36">
          <Plans current={null} onChoose={choose} />
        </section>
      )}

      {valid && sub && <Current sub={sub} />}

      <GatewayDialog
        open={joining !== null}
        onOpenChange={(o) => !o && setJoining(null)}
        title={joining ? `Join ${joining.name}` : "Join"}
        description={joining?.gives}
        amount={joining?.amount}
        currency={joining?.currency}
        busy={join.isPending || leaving}
        error={join.error ? errorMessage(join.error) : null}
        onPay={(gateway) => joining && join.mutate({ target: joining, gateway })}
      />
    </>
  );
}

/** The card, large and set down at a slight angle; pale stone when there's no plan. */
function MemberCard({ sub, pending }: { sub: Subscription | null; pending: boolean }) {
  const { user } = useSession();
  if (pending) return <div aria-hidden="true" className="dark skeleton aspect-[1.586] w-full max-w-[28rem] rounded-2xl md:justify-self-end" />;
  return (
    <div className="w-full max-w-[28rem] animate-rise drop-shadow-[0_24px_28px_rgb(0_0_0/0.45)] [animation-delay:90ms] [animation-duration:700ms] sm:origin-bottom-left sm:-rotate-2 md:justify-self-end">
      <LibraryCard
        name={user?.fullName ?? ""}
        memberId={user?.id}
        planName={sub?.planName}
        validUntil={sub?.endTime}
        state={sub?.valid ? "active" : sub ? "ended" : "none"}
        className="max-w-[28rem]"
      />
    </div>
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

/** On the band: the plan's name and state, and for a live plan the time left, large, with a meter. */
function Standing({ sub }: { sub: Subscription }) {
  const days = sub.daysRemaining ?? 0;
  const s = status(sub);
  const term = termDays(sub);
  const used = term > 0 ? Math.min(1, Math.max(0.03, (term - days) / term)) : 1;

  return (
    <div className="mt-6 animate-rise [animation-delay:100ms] [animation-duration:600ms] sm:mt-8">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h2 className="font-heading text-2xl font-semibold tracking-[-0.015em] text-ink wrap-break-word sm:text-[1.75rem]">{sub.planName}</h2>
        <Badge tone={s.tone}>{s.label}</Badge>
      </div>
      <div className="mt-5 max-w-md">
        {!sub.valid ? (
          <p className="text-lg text-ink-soft">{sub.endTime ? `Ended ${formatDate(sub.endTime)}.` : "Not active."} Choose a plan to borrow again.</p>
        ) : days > 0 ? (
          <>
            <p className="flex flex-wrap items-baseline gap-x-3 text-ink">
              <span className="font-heading text-6xl font-semibold leading-none tracking-[-0.03em] tnum sm:text-7xl">
                <RollingNumber value={String(days)} />
              </span>
              <span className="text-lg text-ink-soft">{days === 1 ? "day left" : "days left"}</span>
            </p>
            <div className="mt-5 flex items-center gap-4">
              <div aria-hidden="true" className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink/15">
                <div className="h-full origin-left animate-rule-in rounded-full bg-accent [animation-delay:200ms]" style={{ width: `${used * 100}%` }} />
              </div>
              {term > 0 && (
                <p className="shrink-0 text-[0.8125rem] text-ink-soft tnum">
                  Day {Math.max(1, term - days)} of {term}
                </p>
              )}
            </div>
          </>
        ) : (
          <p className="font-heading text-3xl font-semibold tracking-[-0.015em] text-ink">Ends within a day</p>
        )}
      </div>
    </div>
  );
}

/** A live plan's facts on a paper slip across the band's foot, the quiet way out, and the other plans. */
function Current({ sub }: { sub: Subscription }) {
  const [cancelling, setCancelling] = useState(false);
  useOnHide(() => setCancelling(false));
  const facts: Array<[string, React.ReactNode]> = [
    ["Started", formatDate(sub.startTime)],
    ["Ends on", formatDate(sub.endTime)],
    ["Books at a time", sub.maxBooksAllowed],
    ["Longest loan", plural(sub.maxDaysPerBook, "day")],
    ["Price", formatMoney(sub.price, sub.currency)],
  ];

  return (
    <>
      <section aria-label="About your plan" className="relative z-10 -mt-10 sm:-mt-12">
        <dl className="relative grid animate-rise grid-cols-2 gap-px overflow-hidden rounded-xl border border-rule bg-rule shadow-[0_1px_2px_rgb(21_32_27/0.08),0_22px_44px_-22px_rgb(10_25_19/0.55)] [animation-delay:180ms] [animation-duration:650ms] sm:grid-cols-3 lg:grid-cols-5 dark:border-rule-strong dark:shadow-[0_1px_2px_rgb(0_0_0/0.4),0_22px_44px_-18px_rgb(0_0_0/0.85)] [&>div:last-child]:col-span-2 lg:[&>div:last-child]:col-span-1">
          <span aria-hidden="true" className="absolute inset-x-5 top-0 z-10 h-px bg-brass/70" />
          {facts.map(([label, value]) => (
            <div key={label} className="bg-surface px-4 py-4 sm:px-5 sm:py-5">
              <dt className="text-[0.8125rem] text-muted">{label}</dt>
              <dd className="mt-1 font-heading text-lg font-semibold tracking-[-0.01em] text-ink tnum sm:text-xl">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          {!sub.autoRenew && <p className="text-[0.8125rem] text-muted">It doesn’t renew by itself.</p>}
          <Button variant="quiet-danger" size="sm" className="-ml-3 sm:ml-auto sm:-mr-3" onClick={() => setCancelling(true)}>
            Cancel membership
          </Button>
        </div>
        <CancelDialog sub={sub} open={cancelling} onOpenChange={setCancelling} />
      </section>

      <Section id="plans-heading" title="Other plans" className="mt-16 sm:mt-20">
        <p className="-mt-1 mb-6 max-w-[70ch] text-sm leading-6 text-muted sm:-mt-2 sm:mb-7">You can be on one plan at a time. Choose another when {sub.planName} ends.</p>
        <Plans current={sub} />
      </Section>
    </>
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

/** The plans side by side. With onChoose each has its button; without (already on a plan) they only describe. */
function Plans({ current, onChoose }: { current: Subscription | null; onChoose?: (plan: SubscriptionPlan) => void }) {
  const plans = useQuery({ queryKey: queryKeys.plans, queryFn: plansApi.available, staleTime: 5 * 60_000 });
  const list = plans.data?.content.filter((p) => p.active && p.id !== current?.planId) ?? [];

  // Whole rows where it can, so no plan is left alone on a row: four two or four across, three three across.
  const n = list.length;
  const columns =
    n === 1
      ? "max-w-md"
      : n === 2
        ? "sm:grid-cols-2 lg:max-w-4xl"
        : n % 4 === 0
          ? "sm:grid-cols-2 xl:grid-cols-4"
          : n % 3 === 0
            ? "md:grid-cols-3"
            : "sm:grid-cols-2 lg:grid-cols-3";

  if (plans.isPending) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading plans">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-xl border border-rule bg-surface p-5 shadow-card sm:p-6">
            <div className="skeleton h-6 w-1/3 rounded" />
            <div className="skeleton mt-3 h-4 w-3/4 rounded" />
            <div className="skeleton mt-6 h-11 w-1/2 rounded" />
            <div className="skeleton mt-6 h-4 w-2/3 rounded" />
            <div className="skeleton mt-3 h-4 w-1/2 rounded" />
          </div>
        ))}
      </div>
    );
  }
  if (plans.isError) {
    return (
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
    );
  }
  if (list.length === 0) {
    return current ? (
      <p className="text-sm text-muted">There are no other plans right now.</p>
    ) : (
      <EmptyState className="bg-surface" title="No plans are open right now" description="New plans appear here when the library opens them." />
    );
  }
  // Each plan spans the same five rows of one grid, so names, prices and facts line up across the row.
  return (
    <ul className={cn("grid gap-x-4 gap-y-8 pt-3 xl:gap-x-5", columns)}>
      {list.map((p, i) => (
        <PlanCard key={p.id} plan={p} index={i} onChoose={onChoose && (() => onChoose(p))} />
      ))}
    </ul>
  );
}

/** A plan as one column of the comparison. Without onChoose (already on a plan) it only describes. */
function PlanCard({ plan: p, index, onChoose }: { plan: SubscriptionPlan; index: number; onChoose?: () => void }) {
  const featured = p.featured || !!p.badgeText;
  return (
    <li
      className={cn(
        "relative row-span-5 grid animate-rise grid-rows-subgrid gap-y-0 rounded-xl border bg-surface px-5 pb-5 pt-7 [animation-duration:550ms] sm:px-6 sm:pb-6",
        featured
          ? "z-10 border-accent shadow-[0_0_0_1px_var(--accent),0_2px_4px_rgb(10_25_19/0.1),0_32px_56px_-24px_rgb(10_25_19/0.6)] lg:-translate-y-4 dark:shadow-[0_0_0_1px_var(--accent),0_32px_56px_-20px_rgb(0_0_0/0.9)]"
          : "border-rule shadow-[0_1px_2px_rgb(21_32_27/0.08),0_22px_44px_-26px_rgb(10_25_19/0.5)] dark:border-rule-strong dark:shadow-[0_1px_2px_rgb(0_0_0/0.4),0_22px_44px_-20px_rgb(0_0_0/0.8)]",
      )}
      style={{ animationDelay: `${index * 70}ms` }}
    >
      {/* The library's own words for the plan it recommends, on a tab across the top edge. */}
      {p.badgeText && (
        <span className="absolute -top-3.5 left-5 max-w-[calc(100%-2.5rem)] truncate rounded-full bg-accent px-3 py-1 text-xs font-semibold leading-5 text-on-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--brass)_55%,transparent)] sm:left-6">
          {p.badgeText}
        </span>
      )}
      <h3 className="font-heading text-[1.375rem] font-semibold tracking-[-0.01em] text-ink wrap-break-word">{p.name}</h3>
      <p className="mt-1.5 text-sm leading-6 text-muted wrap-break-word">{p.description}</p>
      <p className="mt-5 flex flex-wrap items-baseline gap-x-2">
        <span className="font-heading text-[2.75rem] font-semibold leading-none tracking-[-0.025em] text-ink tnum">{formatMoney(p.price, p.currency)}</span>
        <span className="text-sm text-muted">for {plural(p.durationDays, "day")}</span>
      </p>
      <Ledger
        className="mt-5"
        rows={[
          ["Books at a time", p.maxBooksAllowed],
          ["Longest loan", plural(p.maxDaysPerBook, "day")],
        ]}
      />
      {onChoose ? (
        <Button variant={featured ? "primary" : "secondary"} className="mt-6 w-full self-end" onClick={onChoose}>
          Choose {p.name}
        </Button>
      ) : (
        <span aria-hidden="true" />
      )}
    </li>
  );
}
