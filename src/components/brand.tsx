import Link from "next/link";
import { cn } from "@/lib/utils";

/*
 * No "use client" here: the logo is static markup, so server-rendered pages (landing, auth
 * layout, not-found) ship it as HTML with no component JS. The theme toggle needs state and
 * lives in its own client module; it is re-exported so existing imports keep working.
 */
export { ThemeToggle } from "./theme-toggle";

export function Logo({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5 text-ink", className)} aria-label="Folio home">
      <svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true">
        <rect x="3" y="4" width="5" height="18" rx="1" fill="var(--green)" />
        <rect x="9.5" y="6" width="4" height="16" rx="1" fill="var(--brass)" />
        <rect x="15" y="3.5" width="5" height="19" rx="1" transform="rotate(12 15 3.5)" fill="var(--ink)" />
        <path d="M1.5 23h23" stroke="var(--ink)" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <span className="font-display text-[1.375rem] leading-none">Folio</span>
    </Link>
  );
}
