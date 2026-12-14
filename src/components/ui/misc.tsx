import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type Tone = "neutral" | "accent" | "ok" | "warn" | "danger";

const tones: Record<Tone, string> = {
  neutral: "bg-sunk text-ink-soft border-rule",
  accent: "bg-accent-soft text-accent border-accent/25",
  ok: "bg-ok-soft text-ok border-ok/25",
  warn: "bg-warn-soft text-warn border-warn/25",
  danger: "bg-danger-soft text-danger border-danger/25",
};

const dots: Record<Tone, string> = {
  neutral: "bg-muted",
  accent: "bg-accent",
  ok: "bg-ok",
  warn: "bg-warn",
  danger: "bg-danger",
};

export function Badge({ tone = "neutral", className, children }: { tone?: Tone; className?: string; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-px text-xs font-medium leading-5",
        tones[tone],
        className,
      )}
    >
      <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", dots[tone])} />
      {children}
    </span>
  );
}

/** Headline whose lines rise out of a clipped edge. Pass one entry per line. */
export function Lines({ lines, start = 0 }: { lines: React.ReactNode[]; start?: number }) {
  return (
    <>
      {lines.map((line, i) => (
        <span key={i} className="line-mask" style={{ "--i": i + start } as React.CSSProperties}>
          <span>{line}</span>
        </span>
      ))}
    </>
  );
}

/** Title, one line on what the page is for, and the page's own actions on the right. */
export function PageHeader({
  title,
  description,
  actions,
  children,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  /** Above the title: a back link or breadcrumbs. */
  children?: React.ReactNode;
}) {
  return (
    <header className="mb-6 border-b border-rule pb-5 sm:mb-8 sm:pb-6">
      {children}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between sm:gap-8">
        <div className="min-w-0 animate-rise [animation-duration:450ms]">
          <h1 className="font-heading text-2xl font-semibold tracking-[-0.015em] text-ink wrap-break-word sm:text-[1.875rem] sm:leading-9 calm:tracking-tight sm:calm:text-[1.75rem]">{title}</h1>
          {description && <p className="mt-1.5 max-w-[70ch] text-sm leading-6 text-muted">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
      </div>
    </header>
  );
}

export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center rounded-lg border border-dashed border-rule-strong px-5 py-12 text-center sm:px-6", className)}>
      <EmptyShelf />
      <h3 className="mt-4 text-base font-semibold text-ink">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm leading-6 text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

function EmptyShelf() {
  return (
    <svg width="56" height="36" viewBox="0 0 96 56" fill="none" aria-hidden="true" className="text-rule-strong">
      <rect x="14" y="14" width="10" height="36" rx="1.5" fill="currentColor" opacity="0.7" />
      <rect x="26" y="20" width="8" height="30" rx="1.5" fill="currentColor" opacity="0.5" />
      <rect x="40" y="10" width="11" height="40" rx="1.5" transform="rotate(14 40 10)" fill="currentColor" opacity="0.6" />
      <path d="M4 51h88" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/** A white card on the grey page. */
export function Panel({ className, children }: { className?: string; children: React.ReactNode }) {
  return <section className={cn("rounded-lg border border-rule bg-surface shadow-card", className)}>{children}</section>;
}

/** A card's title row: what it shows on the left, a link or control on the right. */
export function PanelHeader({
  title,
  description,
  actions,
  id,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  /** For aria-labelledby on the card. */
  id?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-rule px-4 py-3 sm:px-5", className)}>
      <div className="min-w-0">
        <h2 id={id} className="text-[0.9375rem] font-semibold text-ink">
          {title}
        </h2>
        {description && <p className="text-[0.8125rem] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/**
 * One figure on a dashboard. With href the whole card leads to the list behind the number.
 * `value` undefined shows a placeholder while it loads; null means it couldn't be counted.
 */
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "neutral",
  href,
  className,
}: {
  label: string;
  value: React.ReactNode | undefined | null;
  hint?: React.ReactNode;
  icon?: LucideIcon;
  /** Colours the figure when it needs attention. */
  tone?: Tone;
  href?: string;
  className?: string;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[0.8125rem] font-medium text-muted">{label}</p>
        {Icon && (
          <span className={cn("inline-flex size-8 items-center justify-center rounded-md", tone === "neutral" ? "bg-sunk text-ink-soft" : tones[tone])}>
            <Icon className="size-4" aria-hidden="true" />
          </span>
        )}
      </div>
      <div className="mt-2">
        {value === undefined ? (
          <span className="skeleton block h-8 w-16 rounded" role="status" aria-label={`Loading ${label}`} />
        ) : (
          <span className={cn("block text-[1.75rem] font-semibold leading-8 tracking-tight tnum", tone === "danger" ? "text-danger" : tone === "warn" ? "text-warn" : "text-ink")}>
            {value === null ? "–" : value}
          </span>
        )}
        {hint && <span className="mt-1 block text-[0.8125rem] text-muted">{hint}</span>}
      </div>
    </>
  );
  const card = "block rounded-lg border border-rule bg-surface p-4 shadow-card sm:p-5";
  return href ? (
    <Link href={href} className={cn(card, "transition-colors hover:border-rule-strong hover:bg-sunk/40", className)}>
      {body}
    </Link>
  ) : (
    <div className={cn(card, className)}>{body}</div>
  );
}
