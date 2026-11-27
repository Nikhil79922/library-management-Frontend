import { cn } from "@/lib/utils";

type Tone = "neutral" | "green" | "brass" | "danger";

const tones: Record<Tone, string> = {
  neutral: "bg-sunk text-ink-soft border-rule",
  green: "bg-green-soft text-green border-green/20",
  brass: "bg-brass-soft text-brass border-brass/25",
  danger: "bg-danger-soft text-danger border-danger/25",
};

export function Badge({ tone = "neutral", className, children }: { tone?: Tone; className?: string; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium leading-5",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  children,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between sm:gap-5">
      <div className="min-w-0">
        {children}
        <h1 className="font-display text-3xl leading-[1.1] text-ink wrap-break-word sm:text-4xl">{title}</h1>
        {description && <p className="mt-2 max-w-[62ch] text-[0.9375rem] leading-relaxed text-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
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
    <div className={cn("flex flex-col items-center rounded-xl border border-dashed border-rule-strong px-5 py-12 text-center sm:px-6 sm:py-14", className)}>
      <EmptyShelf />
      <h3 className="mt-5 font-display text-xl text-ink">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

function EmptyShelf() {
  return (
    <svg width="96" height="56" viewBox="0 0 96 56" fill="none" aria-hidden="true" className="text-rule-strong">
      <rect x="14" y="14" width="10" height="36" rx="1.5" fill="currentColor" opacity="0.55" />
      <rect x="26" y="20" width="8" height="30" rx="1.5" fill="currentColor" opacity="0.35" />
      <rect x="40" y="10" width="11" height="40" rx="1.5" transform="rotate(14 40 10)" fill="currentColor" opacity="0.45" />
      <path d="M4 51h88" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function Panel({ className, children }: { className?: string; children: React.ReactNode }) {
  return <section className={cn("rounded-xl border border-rule bg-surface", className)}>{children}</section>;
}
