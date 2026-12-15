import Link from "next/link";
import { cn } from "@/lib/utils";

/** A titled stretch of page, with an optional link or control on the right. */
export function Section({
  id,
  title,
  aside,
  className,
  children,
}: {
  id: string;
  title: React.ReactNode;
  aside?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={className}>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-8 gap-y-2 sm:mb-5">
        <h2 id={id} className="font-heading text-xl font-semibold tracking-[-0.01em] text-ink sm:text-[1.375rem]">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** A quiet text link whose underline draws in. 44px tall for touch; the negative margin gives the space back. */
export function TextLink({ className, children, ...props }: React.ComponentProps<typeof Link>) {
  return (
    <Link className={cn("group -my-2.5 inline-flex min-h-11 items-center text-sm font-medium text-accent", className)} {...props}>
      <span className="draw-link pb-0.5">{children}</span>
    </Link>
  );
}

/** Label on the left, value on the right, each ruled off from the next. */
export function Ledger({ rows, className }: { rows: Array<[label: string, value: React.ReactNode]>; className?: string }) {
  return (
    <dl className={cn("border-t border-rule", className)}>
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-6 border-b border-rule py-2.5 text-sm">
          <dt className="shrink-0 text-muted">{label}</dt>
          <dd className="min-w-0 text-right text-ink wrap-anywhere tnum">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
