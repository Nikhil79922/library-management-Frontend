import Link from "next/link";
import { cn } from "@/lib/utils";

/*
 * No "use client" here: the logo is static markup, so server-rendered pages ship it as HTML with
 * no component JS. The theme toggle needs state and lives in its own client module.
 */
export { ThemeToggle } from "./theme-toggle";

/** An open book seen from above, under a lamp. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={cn("size-7", className)}>
      <circle cx="16" cy="7" r="2.25" fill="var(--accent)" />
      <path d="M16 13.5C13 11.6 8.6 10.9 3.5 11.4v14c5.1-.5 9.500.2 12.500 2.100 3-1.900 7.400-2.600 12.500-2.100v-14c-5.100-.5-9.500.2-12.500 2.100Z" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M16 13.5v14" stroke="currentColor" strokeWidth="1.1" />
    </svg>
  );
}

export function Logo({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5 text-ink pointer-coarse:min-h-11", className)} aria-label="Folio home">
      <Mark />
      <span className="font-heading text-xl font-semibold leading-none tracking-[-0.01em] calm:text-lg calm:tracking-tight">Folio</span>
    </Link>
  );
}
