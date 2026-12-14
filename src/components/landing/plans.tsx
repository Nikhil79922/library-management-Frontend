"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check } from "lucide-react";
import { plansApi } from "@/lib/api/endpoints";
import { queryKeys } from "@/lib/query-config";
import { cn, formatMoney, plural } from "@/lib/utils";
import { Badge } from "@/components/ui/misc";

/** Live plans from the public endpoint, as pricing cards. If it can't be reached, the section says so and still leads to sign-up. */
export function LandingPlans() {
  const plans = useQuery({ queryKey: queryKeys.plans, queryFn: plansApi.available, staleTime: 5 * 60_000, retry: 1 });

  if (plans.isPending) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading plans">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-lg border border-rule bg-surface p-6 shadow-card">
            <div className="skeleton h-5 w-1/3 rounded" />
            <div className="skeleton mt-3 h-4 w-3/4 rounded" />
            <div className="skeleton mt-7 h-10 w-1/2 rounded" />
            <div className="skeleton mt-7 h-4 w-2/3 rounded" />
          </div>
        ))}
      </div>
    );
  }
  if (plans.isError || plans.data.empty) {
    return (
      <p className="rounded-lg border border-rule bg-surface px-6 py-8 text-[0.9375rem] leading-7 text-muted shadow-card">
        {plans.isError ? "Plans can’t be shown right now." : "No plans are open at the moment."} You can still{" "}
        <Link href="/register" className="font-medium text-accent underline-offset-4 hover:underline">
          create an account
        </Link>{" "}
        and choose one later.
      </p>
    );
  }

  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {plans.data.content.map((p) => {
        const featured = p.featured || !!p.badgeText;
        return (
          <li key={p.id} className="reveal">
            <Link
              href="/membership"
              className={cn(
                "group flex h-full flex-col rounded-lg border bg-surface p-6 shadow-card transition-[border-color,box-shadow,translate] duration-200 ease-settle hover:-translate-y-0.5 hover:shadow-pop sm:p-7",
                featured ? "border-accent shadow-[0_0_0_1px_var(--accent)]" : "border-rule hover:border-rule-strong",
              )}
            >
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-base font-semibold text-ink">{p.name}</span>
                {p.badgeText && <Badge tone="accent">{p.badgeText}</Badge>}
              </span>
              {p.description && <span className="mt-1.5 block text-sm leading-6 text-muted">{p.description}</span>}
              <span className="mt-6 flex flex-wrap items-baseline gap-x-1.5">
                <span className="text-4xl font-semibold tracking-tight text-ink tnum">{formatMoney(p.price, p.currency)}</span>
                <span className="text-sm text-muted">for {plural(p.durationDays, "day")}</span>
              </span>
              <span className="mt-6 block flex-1 space-y-2.5 border-t border-rule pt-6 text-sm text-ink-soft">
                <span className="flex items-start gap-2.5">
                  <Check className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
                  {plural(p.maxBooksAllowed, "book")} at a time
                </span>
                <span className="flex items-start gap-2.5">
                  <Check className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
                  Up to {plural(p.maxDaysPerBook, "day")} each
                </span>
              </span>
              <span className="mt-7 inline-flex items-center gap-1.5 text-sm font-medium text-accent">
                Choose {p.name}
                <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
