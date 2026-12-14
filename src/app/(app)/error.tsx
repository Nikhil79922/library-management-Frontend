"use client";

import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { reportError } from "@/lib/monitoring";

/**
 * Catches errors thrown while rendering a page inside the signed-in area.
 * It sits below `(app)/layout.tsx`, so the sidebar, menu and sign-out stay usable,
 * and Next.js clears it when the visitor navigates to another page.
 */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    reportError(error, { source: "app-error-boundary" });
  }, [error]);

  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;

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
