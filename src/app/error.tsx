"use client";

import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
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
    <main role="alert" className="flex min-h-[70dvh] flex-col items-center justify-center px-5 py-16 text-center">
      <span className="inline-flex size-12 items-center justify-center rounded-full bg-danger-soft text-danger">
        <TriangleAlert className="size-6" aria-hidden="true" />
      </span>
      <h1 className="mt-5 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">This page stopped working</h1>
      <p className="mt-3 max-w-md text-[0.9375rem] leading-6 text-muted">An unexpected error interrupted it. Try again, or go back to the front desk.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-2">
        <Button onClick={() => retry()}>Try again</Button>
        <ButtonLink href="/" variant="secondary">
          Go to the front desk
        </ButtonLink>
      </div>
      {digest && <p className="mt-6 font-mono text-xs text-muted tnum">Reference: {digest}</p>}
    </main>
  );
}
