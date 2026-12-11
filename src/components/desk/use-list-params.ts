"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import type { PageResponse } from "@/lib/api/types";

/** Rows per page on every desk list. */
export const DESK_PAGE_SIZE = 20;

/**
 * List state (page, tab, filters) lives in the URL so a filtered list can be reloaded, shared and
 * returned to with Back. Pages are 1-based in the URL and 0-based everywhere else, as in Spring.
 */
export function useListParams() {
  const params = useSearchParams();

  /*
   * Native history rather than router.replace: Next keeps useSearchParams in step with it, nothing is
   * fetched, and it's synchronous, so two quick changes (loan tab, then fine tab) both land.
   */
  const set = (patch: Record<string, string | number | null | undefined>) => {
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === undefined || value === "") next.delete(key);
      else next.set(key, String(value));
    }
    const qs = next.toString();
    window.history.replaceState(null, "", qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
  };

  /** Zero-based page held under `key`. */
  const page = (key = "page") => {
    const n = Number(params.get(key));
    return Number.isInteger(n) && n > 1 ? n - 1 : 0;
  };

  /** Go to a zero-based page and bring the top of the list back into view. */
  const goTo = (target: number, { key = "page", listId }: { key?: string; listId?: string } = {}) => {
    set({ [key]: target > 0 ? target + 1 : null });
    const list = listId ? document.getElementById(listId) : null;
    if (list) list.scrollIntoView({ block: "start" });
    else window.scrollTo({ top: 0 });
  };

  /** A positive whole number, or undefined for anything else the URL might hold. */
  const id = (key: string) => {
    const n = Number(params.get(key));
    return Number.isSafeInteger(n) && n > 0 ? n : undefined;
  };

  /** One of the allowed values, falling back to the first. */
  const oneOf = <T extends string>(key: string, allowed: readonly T[]): T => {
    const value = params.get(key) as T | null;
    return value && allowed.includes(value) ? value : allowed[0];
  };

  return { set, page, goTo, id, oneOf };
}

/** Settling the last row on the last page leaves that page empty, so step back to one that has rows. */
export function useClampPage(data: PageResponse<unknown> | undefined, isPlaceholder: boolean, page: number, goTo: (page: number) => void) {
  const last = data && !isPlaceholder && data.totalElements > 0 ? data.totalPages - 1 : null;
  useEffect(() => {
    if (last !== null && page > last) goTo(last);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last, page]);
}
