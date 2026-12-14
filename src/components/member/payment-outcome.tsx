import { CircleAlert, CircleCheck } from "lucide-react";
import { Lines } from "@/components/ui/misc";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

const ICON = {
  waiting: { className: "bg-accent-soft text-accent", icon: <Spinner className="size-5" /> },
  done: { className: "bg-ok-soft text-ok", icon: <CircleCheck className="size-6" aria-hidden="true" /> },
  stopped: { className: "bg-warn-soft text-warn", icon: <CircleAlert className="size-6" aria-hidden="true" /> },
} as const;

/** Result of a trip to the payment page: a status card with what happened, what it means, and where to go next. */
export function PaymentOutcome({
  state,
  lines,
  children,
  actions,
}: {
  state: "waiting" | "done" | "stopped";
  /** The headline, in pieces; shown as one line. */
  lines: string[];
  children: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const title = lines.join(" ");
  const icon = ICON[state];
  return (
    <section className="flex min-h-[calc(100dvh-16rem)] items-center justify-center py-4 sm:py-8" aria-live="polite" aria-busy={state === "waiting" || undefined}>
      <div className="w-full max-w-lg overflow-hidden rounded-lg border border-rule bg-surface text-center shadow-card">
        <span aria-hidden="true" className="relative block h-1 w-full overflow-hidden bg-sunk">
          {state === "waiting" ? (
            <span className="absolute inset-y-0 left-0 w-full animate-[shimmer_1.8s_ease-in-out_infinite] bg-linear-to-r from-transparent via-accent to-transparent" />
          ) : (
            <span key={title} className={cn("absolute inset-0 origin-left animate-rule-in", state === "done" ? "bg-ok" : "bg-warn")} />
          )}
        </span>
        <div className="px-5 pb-7 pt-8 sm:px-10 sm:pb-9 sm:pt-10">
          {/* Keyed by its words, so a new outcome arrives afresh. */}
          <span key={`${state}:${title}`} className={cn("mx-auto inline-flex size-12 animate-check-in items-center justify-center rounded-full", icon.className)}>
            {icon.icon}
          </span>
          <h1 key={title} className="mt-5 text-2xl font-semibold tracking-tight text-ink text-balance sm:text-[1.75rem] sm:leading-9">
            <Lines lines={[title]} />
          </h1>
          <div className="mx-auto mt-3 max-w-[46ch] animate-rise space-y-2 text-sm leading-6 text-muted [animation-delay:180ms] [animation-duration:500ms]">{children}</div>
          {actions && <div className="mt-7 flex animate-rise flex-wrap justify-center gap-2 [animation-delay:260ms] [animation-duration:500ms]">{actions}</div>}
        </div>
      </div>
    </section>
  );
}

/** The happy ending for a membership, however it was confirmed. */
export const MEMBER_LINES = ["You’re a", "member"];
