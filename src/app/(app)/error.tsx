"use client";

import { useEffect } from "react";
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
    <section role="alert" className="mx-auto flex max-w-xl flex-col items-center py-16 text-center">
      <h1 className="font-display text-3xl text-ink sm:text-4xl">This page stopped working</h1>
      <p className="mt-3 text-muted">
        Something unexpected went wrong while showing it. Your other pages still work. Try again, or pick another page
        from the menu.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-2">
        <Button onClick={() => retry()}>Try again</Button>
        <ButtonLink href="/dashboard" variant="secondary">
          Back to overview
        </ButtonLink>
      </div>
      {digest && <p className="mt-6 text-xs text-muted tnum">Reference: {digest}</p>}
    </section>
  );
}
