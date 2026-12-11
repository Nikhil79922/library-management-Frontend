import { cn } from "@/lib/utils";

export type Tone = "neutral" | "accent" | "ok" | "warn" | "danger";

const tones: Record<Tone, string> = {
  neutral: "text-ink-soft border-rule-strong",
  accent: "bg-accent-soft text-accent border-accent/30",
  ok: "bg-ok-soft text-ok border-ok/30",
  warn: "bg-warn-soft text-warn border-warn/30",
  danger: "bg-danger-soft text-danger border-danger/30",
};

export function Badge({ tone = "neutral", className, children }: { tone?: Tone; className?: string; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs leading-5",
        tones[tone],
        className,
      )}
    >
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
    <header className="relative mb-8 pb-7 sm:mb-10 sm:pb-9 short:mb-6 short:pb-5">
      {children}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between sm:gap-8">
        <div className="min-w-0">
          <h1 className="font-display text-[2.75rem] leading-[1] text-ink wrap-break-word sm:text-6xl short:text-[2.75rem] lg:text-[5.25rem]">
            <Lines lines={[title]} />
          </h1>
          {description && (
            <p className="mt-4 max-w-[58ch] animate-rise text-base leading-relaxed text-muted [animation-delay:180ms]">{description}</p>
          )}
        </div>
        {actions && <div className="flex shrink-0 animate-rise flex-wrap gap-2 [animation-delay:240ms] sm:pb-2">{actions}</div>}
      </div>
      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-px origin-left animate-rule-in bg-rule-strong" />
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
    <div className={cn("flex flex-col items-center border-y border-rule px-5 py-14 text-center sm:px-6 sm:py-14", className)}>
      <EmptyShelf />
      <h3 className="mt-6 font-display text-3xl leading-tight text-ink">{title}</h3>
      {description && <p className="mt-1.5 max-w-md leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-7">{action}</div>}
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
  return <section className={cn("border border-rule bg-surface", className)}>{children}</section>;
}
