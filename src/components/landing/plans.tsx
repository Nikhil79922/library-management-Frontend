"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { plansApi } from "@/lib/api/endpoints";
import type { SubscriptionPlan } from "@/lib/api/types";
import { queryKeys } from "@/lib/query-config";
import { cn, formatMoney, formatNumber } from "@/lib/utils";
import { ButtonLink } from "@/components/ui/button";
import { Badge } from "@/components/ui/misc";

/** The plans anyone can join, straight from the public endpoint. Shared by the hero card and the price list (one request). */
export function usePublicPlans() {
  return useQuery({ queryKey: queryKeys.plans, queryFn: plansApi.available, staleTime: 5 * 60_000, retry: 1 });
}

/** One figure of a plan: the number large, what it counts beneath. */
function Figure({ label, value, unit, soft }: { label: string; value: string; unit: string; soft?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col-reverse gap-1.5">
      <dt className={cn("text-[0.8125rem] leading-5", soft ? "text-ink-soft" : "text-muted")}>
        <span className="sr-only">{label}: </span>
        {unit}
      </dt>
      <dd className="font-heading text-[1.75rem] font-medium leading-none tracking-[-0.01em] text-ink tnum sm:text-[2rem]">{value}</dd>
    </div>
  );
}

const row = "grid gap-6 px-5 py-7 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_12rem] lg:items-center lg:gap-10 lg:py-8";

/**
 * A plan as one line of the price list. The featured plan is bound in the library card's own green cloth with
 * its brass edge, and stands a little proud of the list: the card is what that plan gets you.
 */
function PlanRow({ plan }: { plan: SubscriptionPlan }) {
  const featured = plan.featured;
  return (
    <li
      className={cn(
        "reveal relative",
        row,
        featured ? "dark library-card--live z-10 -mx-2 rounded-xl text-ink sm:-mx-4 lg:py-10" : "border-t border-rule first:border-t-0 [[data-featured]+&]:border-t-0",
      )}
      data-featured={featured ? "" : undefined}
    >
      {featured && <span aria-hidden="true" className="absolute inset-x-5 top-0 h-px bg-brass/60 sm:inset-x-8" />}
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <h3 className={cn("font-heading font-semibold tracking-[-0.01em] text-ink", featured ? "text-[1.75rem]" : "text-2xl")}>{plan.name}</h3>
          {plan.badgeText && <Badge tone="accent">{plan.badgeText}</Badge>}
        </div>
        {plan.description && <p className={cn("mt-1.5 max-w-[42ch] text-[0.9375rem] leading-6", featured ? "text-ink-soft" : "text-muted")}>{plan.description}</p>}
      </div>
      <dl className="grid grid-cols-3 gap-4 sm:gap-8">
        <Figure soft={featured} label="Price" value={formatMoney(plan.price, plan.currency)} unit={`for ${plan.durationDays === 1 ? "1 day" : `${formatNumber(plan.durationDays)} days`}`} />
        <Figure soft={featured} label="Books" value={formatNumber(plan.maxBooksAllowed)} unit={plan.maxBooksAllowed === 1 ? "book at a time" : "books at a time"} />
        <Figure soft={featured} label="Loan length" value={formatNumber(plan.maxDaysPerBook)} unit={plan.maxDaysPerBook === 1 ? "day per book" : "days per book"} />
      </dl>
      <ButtonLink
        href={`/register?plan=${encodeURIComponent(plan.planCode)}`}
        variant={featured ? "primary" : "secondary"}
        size="lg"
        className="w-full lg:justify-self-end"
      >
        Choose {plan.name}
      </ButtonLink>
    </li>
  );
}

/** Live plans as a price list. If they can't be reached, the section says so and still leads to sign-up. */
export function LandingPlans() {
  const plans = usePublicPlans();

  if (plans.isPending) {
    return (
      <div role="status" aria-label="Loading plans" className="divide-y divide-rule overflow-hidden rounded-xl border border-rule bg-surface">
        {[0, 1, 2].map((i) => (
          <div key={i} className={row}>
            <div>
              <div className="skeleton h-6 w-28 rounded" />
              <div className="skeleton mt-2.5 h-4 w-3/4 rounded" />
            </div>
            <div className="grid grid-cols-3 gap-4 sm:gap-8">
              {[0, 1, 2].map((k) => (
                <div key={k}>
                  <div className="skeleton h-7 w-14 rounded" />
                  <div className="skeleton mt-2 h-3.5 w-20 max-w-full rounded" />
                </div>
              ))}
            </div>
            <div className="skeleton h-11 rounded-md" />
          </div>
        ))}
      </div>
    );
  }
  if (plans.isError || plans.data.empty) {
    return (
      <p className="rounded-xl border border-rule bg-surface px-6 py-8 text-[0.9375rem] leading-7 text-muted">
        {plans.isError ? "Plans can’t be shown right now." : "No plans are open at the moment."} You can still{" "}
        <Link href="/register" className="font-medium text-accent underline underline-offset-4 hover:text-accent-hover">
          create an account
        </Link>{" "}
        and choose one later.
      </p>
    );
  }

  return (
    <ul className="rounded-xl border border-rule bg-surface shadow-card">
      {plans.data.content.map((p) => (
        <PlanRow key={p.id} plan={p} />
      ))}
    </ul>
  );
}
