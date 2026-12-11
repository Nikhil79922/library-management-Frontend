import { Lines } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

/** Result of a trip to the payment page: one very large line, what it means, and where to go next. */
export function PaymentOutcome({
  state,
  lines,
  children,
  actions,
}: {
  state: "waiting" | "done" | "stopped";
  /** The headline, one entry per line. */
  lines: string[];
  children: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <section className="flex min-h-[calc(100dvh-14rem)] flex-col justify-center" aria-live="polite" aria-busy={state === "waiting" || undefined}>
      {/* Keyed by its words, so a new outcome rises in afresh. */}
      <h1
        key={lines.join(" ")}
        className={cn("font-display leading-[0.95] text-ink", state === "done" ? "text-[clamp(3.5rem,13vw,12rem)]" : "text-[clamp(3rem,9vw,8.5rem)]")}
      >
        <Lines lines={lines} />
      </h1>
      <span aria-hidden="true" className="relative mt-8 block h-px w-full overflow-hidden bg-rule sm:mt-12">
        {state === "waiting" ? (
          <span className="absolute inset-y-0 left-0 w-full animate-[shimmer_2.2s_ease-in-out_infinite] bg-linear-to-r from-transparent via-accent to-transparent" />
        ) : (
          <span className={cn("absolute inset-0 origin-left animate-rule-in", state === "done" ? "bg-accent" : "bg-rule-strong")} />
        )}
      </span>
      <div className="mt-7 flex flex-wrap items-end justify-between gap-x-12 gap-y-8 sm:mt-9">
        <div className="max-w-[54ch] animate-rise space-y-3 text-lg leading-relaxed text-muted [animation-delay:280ms]">{children}</div>
        {actions && <div className="flex animate-rise flex-wrap gap-3 [animation-delay:380ms]">{actions}</div>}
      </div>
    </section>
  );
}

/** The happy ending for a membership, however it was confirmed. */
export const MEMBER_LINES = ["You’re a", "member"];
