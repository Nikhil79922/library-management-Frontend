"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { plansApi } from "@/lib/api/endpoints";
import { queryKeys } from "@/lib/query-config";
import { formatMoney, plural } from "@/lib/utils";
import { Badge } from "@/components/ui/misc";

/** Live plans from the public endpoint. If it can't be reached, the section says so and still leads to sign-up. */
export function LandingPlans() {
  const plans = useQuery({ queryKey: queryKeys.plans, queryFn: plansApi.available, staleTime: 5 * 60_000, retry: 1 });

  if (plans.isPending) {
    return (
      <div className="border-t border-rule" role="status" aria-label="Loading plans">
        {[0, 1, 2].map((i) => (
          <div key={i} className="border-b border-rule py-8">
            <div className="skeleton h-12 w-2/3" />
          </div>
        ))}
      </div>
    );
  }
  if (plans.isError || plans.data.empty) {
    return (
      <p className="border-y border-rule py-12 text-lg text-muted">
        {plans.isError ? "Plans can’t be shown right now." : "No plans are open at the moment."} You can still{" "}
        <Link href="/register" className="text-accent underline underline-offset-4">
          create an account
        </Link>{" "}
        and choose one later.
      </p>
    );
  }

  return (
    <ul className="border-t border-rule">
      {plans.data.content.map((p) => (
        <li key={p.id} className="reveal border-b border-rule">
          <Link
            href="/membership"
            className="group relative isolate grid gap-x-8 gap-y-3 overflow-hidden py-8 transition-colors duration-500 ease-expo before:absolute before:inset-0 before:-z-10 before:origin-bottom before:scale-y-0 before:bg-accent before:transition-[scale] before:duration-500 before:ease-[cubic-bezier(0.16,1,0.3,1)] hover:text-on-accent hover:before:scale-y-100 focus-visible:text-on-accent focus-visible:before:scale-y-100 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto]"
          >
            <span className="flex flex-wrap items-center gap-x-5 gap-y-2 transition-[color,translate] duration-500 ease-expo group-hover:translate-x-6 group-focus-visible:translate-x-6 max-sm:translate-x-0!">
              <span className="font-display text-5xl leading-none sm:text-7xl">{p.name}</span>
              {p.badgeText && <Badge tone="accent">{p.badgeText}</Badge>}
            </span>
            <span className="text-muted transition-[color,translate] duration-500 ease-expo group-hover:translate-x-6 group-focus-visible:translate-x-6 max-sm:translate-x-0! group-hover:text-on-accent group-focus-visible:text-on-accent sm:col-start-1 lg:col-start-2 lg:pb-1">
              {plural(p.maxBooksAllowed, "book")} at a time, up to {plural(p.maxDaysPerBook, "day")} each
            </span>
            <span className="sm:col-start-2 sm:row-span-2 sm:row-start-1 sm:text-right lg:col-start-3 lg:row-span-1 transition-[color,translate] duration-500 ease-expo group-hover:-translate-x-6 group-focus-visible:-translate-x-6 max-sm:translate-x-0!">
              <span className="font-display text-4xl leading-none tnum sm:text-5xl">{formatMoney(p.price, p.currency)}</span>
              <span className="mt-1 block text-sm opacity-75">for {plural(p.durationDays, "day")}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
