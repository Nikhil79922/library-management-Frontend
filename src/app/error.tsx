"use client";

import { useEffect } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { reportError } from "@/lib/monitoring";

/**
 * Catches errors in pages outside the signed-in area (landing, sign-in and
 * registration screens). Errors in the root layout itself go to `global-error.tsx`.
 */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    reportError(error, { source: "root-error-boundary" });
  }, [error]);

  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;

  return (
    <main role="alert" className="flex min-h-[70dvh] flex-col items-center justify-center px-5 text-center">
      <h1 className="font-display text-4xl text-ink">This page stopped working</h1>
      <p className="mt-3 max-w-md text-muted">An unexpected error interrupted it. Try again, or go back to the front desk.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-2">
        <Button onClick={() => retry()}>Try again</Button>
        <ButtonLink href="/" variant="secondary">
          Go to the front desk
        </ButtonLink>
      </div>
      {digest && <p className="mt-6 text-xs text-muted tnum">Reference: {digest}</p>}
    </main>
  );
}
