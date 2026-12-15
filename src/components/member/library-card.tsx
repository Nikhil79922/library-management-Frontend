import { Mark } from "@/components/brand";
import { cn, formatDate } from "@/lib/utils";

export type CardState = "active" | "none" | "ended";

/**
 * The member's library card: the one object on the members' side that carries the brand. Green book cloth,
 * a brass-foil wordmark, the member's name and number, and what their plan allows. It is the same card on
 * Home, on Membership and when a payment starts a plan (`issuing` plays its one entrance).
 *
 * Purely presentational: callers pass what they already loaded. With no plan it turns to plain stone and
 * says so, so the card is never a promise the member doesn't hold.
 */
export function LibraryCard({
  name,
  memberId,
  planName,
  validUntil,
  state = "active",
  issuing = false,
  className,
}: {
  name: string;
  memberId?: number | null;
  /** The plan's name; omitted when there is no plan. */
  planName?: string | null;
  /** ISO date the plan runs until. */
  validUntil?: string | null;
  state?: CardState;
  /** Plays the card's one entrance: for the moment a plan starts. */
  issuing?: boolean;
  className?: string;
}) {
  const live = state === "active";
  const number = memberId != null ? String(memberId).padStart(5, "0") : null;
  const note = live && validUntil ? `Valid until ${formatDate(validUntil)}` : state === "ended" ? "Plan ended" : "No plan yet";

  return (
    <figure
      aria-label={`Library card for ${name}. ${live && planName ? `${planName} plan. ` : ""}${note}.`}
      className={cn(
        "library-card relative isolate flex aspect-[1.586] w-full max-w-[26rem] select-none flex-col justify-between overflow-hidden rounded-2xl p-5 sm:p-6",
        live ? "library-card--live text-[#f3efe2]" : "library-card--blank text-ink",
        issuing && "library-card--issuing",
        className,
      )}
    >
      {/* Wordmark and the card's name for itself. */}
      <div className="flex items-start justify-between gap-4">
        <span className="flex items-center gap-2">
          <Mark className={cn("size-6", live ? "text-[#e3cf98]" : "text-ink-soft")} />
          <span className={cn("font-heading text-xl font-semibold leading-none tracking-[-0.01em]", live && "library-card__foil")}>Folio</span>
        </span>
        <span className={cn("text-[0.8125rem] font-medium", live ? "text-[#e3cf98]/90" : "text-muted")}>Library card</span>
      </div>

      <div>
        <p className="truncate font-heading text-[clamp(1.25rem,4.2vw,1.625rem)] font-semibold leading-tight tracking-[-0.01em]">{name}</p>
        {number && <p className={cn("tnum mt-1 text-[0.8125rem]", live ? "text-[#f3efe2]/70" : "text-muted")}>Member no. {number}</p>}
        <div className={cn("mt-3 h-px", live ? "bg-[#d9bf7c]/45" : "bg-rule-strong")} aria-hidden="true" />
        <div className="mt-3 flex items-end justify-between gap-4 text-sm">
          <span className={cn("min-w-0 truncate font-medium", !live && "text-ink-soft")}>{live && planName ? `${planName} plan` : planName ?? "Choose a plan to borrow"}</span>
          <span className={cn("tnum shrink-0 text-right", live ? "text-[#f3efe2]/80" : "text-muted")}>{note}</span>
        </div>
      </div>
    </figure>
  );
}
