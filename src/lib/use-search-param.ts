"use client";

import { useSyncExternalStore } from "react";

/*
 * `useSearchParams()` suspends while a page is prerendered (search params aren't known at build
 * time), so everything under its <Suspense> boundary is missing from the static HTML and only
 * appears after hydration. For values that are only read after an interaction (e.g. the
 * post-sign-in `?next=` destination), this hook lets the whole form ship in the static shell:
 * it returns null during prerender and hydration, then the real value immediately after.
 *
 * Don't use it for values that decide what the first render shows (a reset token, a prefilled
 * email): those belong behind <Suspense> with `useSearchParams()`.
 */

function subscribe(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}

const serverSnapshot = () => null;

export function useClientSearchParam(name: string): string | null {
  return useSyncExternalStore(subscribe, () => new URLSearchParams(window.location.search).get(name), serverSnapshot);
}
