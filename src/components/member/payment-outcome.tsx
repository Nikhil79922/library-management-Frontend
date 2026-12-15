"use client";

import { useEffect, useState } from "react";
import { CircleAlert, CircleCheck } from "lucide-react";
import { useSession } from "@/lib/auth/use-session";
import { useMySubscription } from "@/lib/hooks";
import { Lines } from "@/components/ui/misc";
import { Spinner } from "@/components/ui/spinner";
import { LibraryCard } from "@/components/member/library-card";
import { cn } from "@/lib/utils";

const ICON = {
  waiting: { className: "bg-accent-soft text-accent", icon: <Spinner className="size-5" /> },
  done: { className: "bg-ok-soft text-ok", icon: <CircleCheck className="size-6" aria-hidden="true" /> },
  stopped: { className: "bg-warn-soft text-warn", icon: <CircleAlert className="size-6" aria-hidden="true" /> },
} as const;

/** The happy ending for a membership, however it was confirmed. */
export const MEMBER_LINES = ["You’re a", "member"];

/**
 * Result of a trip to the payment page: what happened, what it means, and where to go next, set calmly in the
 * middle of the page. When a membership has just started, the member's library card is issued above it.
 */
export function PaymentOutcome({
  state,
  lines,
  children,
  actions,
  card,
}: {
  state: "waiting" | "done" | "stopped";
  /** The headline, in pieces; shown as one line. */
  lines: string[];
  children: React.ReactNode;
  actions?: React.ReactNode;
  /** Issue the library card above the headline. On by default when a membership has just started (MEMBER_LINES). */
  card?: boolean;
}) {
  const title = lines.join(" ");
  const icon = ICON[state];
  const issuing = state === "done" && (card ?? title === MEMBER_LINES.join(" "));
  const mark = (
    // Keyed by its words, so a new outcome arrives afresh.
    <span key={`${state}:${title}`} className={cn("mx-auto inline-flex size-14 animate-check-in items-center justify-center rounded-full", icon.className)}>
      {icon.icon}
    </span>
  );

  return (
    <section
      className="flex min-h-[calc(100dvh-16rem)] items-center justify-center py-6 sm:py-10"
      aria-live="polite"
      aria-busy={state === "waiting" || undefined}
    >
      <div className="w-full max-w-xl text-center">
        {issuing ? <IssuedCard fallback={mark} /> : mark}
        <h1 key={title} className="mt-6 font-heading text-[1.75rem] font-semibold leading-tight tracking-[-0.015em] text-ink text-balance sm:mt-7 sm:text-[2.25rem]">
          <Lines lines={[title]} />
        </h1>
        <div className="mx-auto mt-3 max-w-[46ch] animate-rise space-y-2 text-[0.9375rem] leading-6 text-muted [animation-delay:180ms] [animation-duration:500ms]">
          {children}
        </div>
        {actions && <div className="mt-8 flex animate-rise flex-wrap justify-center gap-2 [animation-delay:260ms] [animation-duration:500ms]">{actions}</div>}
      </div>
    </section>
  );
}

/**
 * The member's card, issued: it plays its one entrance as the plan starts. The plan is read afresh (the payment
 * has only just been settled); until it answers the card's place is held, and if no plan shows, the tick stands in.
 */
function IssuedCard({ fallback }: { fallback: React.ReactNode }) {
  const { user } = useSession();
  const subscription = useMySubscription();
  const { refetch } = subscription;
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let live = true;
    void refetch().finally(() => live && setChecked(true));
    return () => {
      live = false;
    };
  }, [refetch]);

  const sub = subscription.data;
  const size = "mx-auto w-full max-w-[21rem] sm:max-w-[24rem]";
  if (user && sub?.valid) {
    return <LibraryCard issuing name={user.fullName} memberId={user.id} planName={sub.planName} validUntil={sub.endTime} className={size} />;
  }
  if (!checked) return <div aria-hidden="true" className={cn("aspect-[1.586]", size)} />;
  return fallback;
}
