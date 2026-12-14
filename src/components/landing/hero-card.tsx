"use client";

import { useMemo } from "react";
import { BookCover } from "@/components/book/book-cover";
import { LibraryCard } from "@/components/member/library-card";
import { cn } from "@/lib/utils";
import { usePublicPlans } from "./plans";

/** "YYYY-MM-DD", `days` from today, in the visitor's own time zone. */
function daysFromToday(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Entrances wait while the opening titles are up, as the headline does. */
const held = "animate-rise [animation-duration:1100ms] [html:not(.intro-seen,.intro-out)_&]:[animation-play-state:paused]";

/**
 * What a visitor gets, as a still life in front of the shelves: two books to take home and the library card,
 * made out for the plan the library features (or its first) and valid for exactly as long as that plan would
 * run if started today. Nothing on the card is made up. Until the plans arrive its place is held, so nothing
 * moves; if they can't be loaded the books stand alone. The books show from a small tablet up, and on phones
 * tall enough to spare the room, where the card keeps its full width and the books just show above it.
 */
export function HeroCard({ className }: { className?: string }) {
  const plans = usePublicPlans();
  const list = plans.data?.content ?? [];
  const plan = list.find((p) => p.featured) ?? list[0];
  const until = useMemo(() => (plan ? daysFromToday(plan.durationDays) : null), [plan]);

  return (
    <div className={cn("w-[min(20rem,88vw)] sm:w-[27rem] lg:w-full lg:max-w-[34rem] lg:justify-self-end", className)}>
      <div className="relative aspect-[1.586] sm:aspect-[1.08] [@media(min-height:760px)]:aspect-[1.15] [@media(min-height:760px)]:sm:aspect-[1.08]">
        {/* The books are scenery, hidden from assistive tech; the card carries the meaning. */}
        <div aria-hidden="true" className="absolute inset-0 hidden sm:block [@media(min-height:760px)]:block">
          <div className={cn("absolute left-[5%] top-0 w-[39%] -rotate-[7deg] [animation-delay:200ms]", held)}>
            <BookCover title="Gitanjali" author="Rabindranath Tagore" seed="hero-7" className="shadow-[0_30px_50px_-24px_rgba(0,0,0,.9)]" />
          </div>
          <div className={cn("absolute left-[46%] top-[5%] w-[36%] rotate-[6deg] [animation-delay:280ms]", held)}>
            <BookCover title="Middlemarch" author="George Eliot" seed="hero-middlemarch" className="shadow-[0_30px_50px_-24px_rgba(0,0,0,.9)]" />
          </div>
        </div>
        {plan && (
          <div
            className={cn(
              "absolute bottom-0 left-0 w-full -rotate-3 rounded-2xl shadow-[0_40px_70px_-28px_rgba(0,0,0,.9)] [animation-delay:380ms]",
              "sm:bottom-[3%] sm:left-[7%] sm:w-[86%]",
              held,
            )}
          >
            <LibraryCard name="Your name" state="active" planName={plan.name} validUntil={until} className="max-w-none" />
          </div>
        )}
      </div>
      <p className="mt-4 min-h-5 text-sm leading-5 text-muted sm:mt-5">{plan ? `Your card, if you start ${plan.name} today.` : null}</p>
    </div>
  );
}
