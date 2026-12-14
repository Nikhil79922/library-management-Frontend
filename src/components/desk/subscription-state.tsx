import { PaymentBadge } from "@/components/library/status";
import { Badge } from "@/components/ui/misc";
import type { Subscription } from "@/lib/api/types";
import { formatDate } from "@/lib/utils";

/**
 * Whether the membership counts right now, then how its payment stands when that isn't simply
 * "confirmed". `valid` already means active, paid and inside its dates.
 */
export function SubscriptionState({ subscription: s }: { subscription: Subscription }) {
  const state = s.cancelledAt
    ? { label: "Cancelled", tone: "neutral" as const }
    : s.valid
      ? { label: "Active", tone: "ok" as const }
      : s.expired
        ? { label: "Expired", tone: "neutral" as const }
        : { label: "Not active", tone: "neutral" as const };
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Badge tone={state.tone}>{state.label}</Badge>
      {s.paymentStatus !== "CONFIRMED" && (
        <span className="inline-flex items-center gap-1.5">
          <span className="sr-only">Payment</span>
          <PaymentBadge status={s.paymentStatus} />
        </span>
      )}
      {s.cancelledAt && <span className="w-full text-[0.8125rem] leading-5 text-muted tnum">on {formatDate(s.cancelledAt)}</span>}
    </div>
  );
}
