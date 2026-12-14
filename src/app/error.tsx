"use client";

import { useEffect } from "react";
import { ReadingRoom } from "@/components/landing/reading-room";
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
    <ReadingRoom role="alert">
      <h1 className="max-w-[16ch] font-heading text-[clamp(2.5rem,9vw,5.5rem)] font-medium leading-[1.04] tracking-[-0.025em] text-balance text-ink">
        This page stopped working
      </h1>
      <p className="mt-5 max-w-[44ch] text-[1.0625rem] leading-7 text-ink-soft sm:text-lg sm:leading-8">
        Something went wrong on our side while it was loading. Try again, or start from the home page.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Button size="lg" onClick={() => retry()} className="sm:h-12 sm:px-7 sm:text-base">
          Try again
        </Button>
        <ButtonLink href="/" variant="secondary" size="lg" className="sm:h-12 sm:px-7 sm:text-base">
          Go to the home page
        </ButtonLink>
      </div>
      {digest && <p className="mt-8 text-sm text-ink-soft tnum">Reference {digest}</p>}
    </ReadingRoom>
  );
}
