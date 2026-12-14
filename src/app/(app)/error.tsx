"use client";

import { useEffect } from "react";
import { BookDashed, TriangleAlert } from "lucide-react";
import { useSession } from "@/lib/auth/use-session";
import { Button, ButtonLink } from "@/components/ui/button";
import { reportError } from "@/lib/monitoring";

/**
 * Catches errors thrown while rendering a page inside the signed-in area.
 * It sits below `(app)/layout.tsx`, so the header, menu and sign-out stay usable,
 * and Next.js clears it when the visitor navigates to another page.
 * Staff see the console's version unchanged; members get the reading room's.
 */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  const { canManage } = useSession();
  useEffect(() => {
    reportError(error, { source: "app-error-boundary" });
  }, [error]);

  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;

  if (canManage) {
    return (
      <section role="alert" className="mx-auto mt-6 max-w-lg rounded-lg border border-rule bg-surface px-5 py-10 text-center shadow-card sm:mt-12 sm:px-10">
        <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-danger-soft text-danger">
          <TriangleAlert className="size-6" aria-hidden="true" />
        </span>
        <h1 className="mt-5 text-2xl font-semibold tracking-tight text-ink">This page stopped working</h1>
        <p className="mt-2 text-sm leading-6 text-muted">
          Something unexpected went wrong while showing it. Your other pages still work. Try again, or pick another page
          from the menu.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-2">
          <Button onClick={() => retry()}>Try again</Button>
          <ButtonLink href="/dashboard" variant="secondary">
            Back to overview
          </ButtonLink>
        </div>
        {digest && <p className="mt-6 font-mono text-xs text-muted tnum">Reference: {digest}</p>}
      </section>
    );
  }

  return (
    <section role="alert" className="mx-auto flex min-h-[calc(100dvh-16rem)] max-w-xl flex-col items-center justify-center py-8 text-center">
      <span className="inline-flex size-14 animate-check-in items-center justify-center rounded-full bg-sunk text-ink-soft">
        <BookDashed className="size-6" aria-hidden="true" />
      </span>
      <h1 className="mt-6 font-heading text-[1.75rem] font-semibold leading-tight tracking-[-0.015em] text-ink text-balance sm:mt-7 sm:text-[2.25rem]">
        This page didn’t load
      </h1>
      <p className="mt-3 max-w-[46ch] text-[0.9375rem] leading-6 text-muted">
        Something went wrong while showing it. Nothing you’ve borrowed or paid has changed. Try again, or go back to Home; the menu still works too.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-2">
        <Button onClick={() => retry()}>Try again</Button>
        <ButtonLink href="/dashboard" variant="secondary">
          Go to Home
        </ButtonLink>
      </div>
      {digest && (
        <p className="mt-8 max-w-[46ch] text-[0.8125rem] leading-5 text-muted">
          If it keeps happening, tell the library desk this reference: <span className="font-medium text-ink-soft tnum wrap-anywhere">{digest}</span>
        </p>
      )}
    </section>
  );
}
