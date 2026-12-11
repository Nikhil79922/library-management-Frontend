import type { QueryClient } from "@tanstack/react-query";

/*
 * Query keys and freshness, kept free of other app imports so the root Providers can use them
 * without pulling page-level code into every route's first load. Re-exported from `@/lib/hooks`.
 */

export const queryKeys = {
  /** Every book query: searches and details. */
  books: ["books"] as const,
  /** Every search page (catalogue, dashboard "Recently added"), but not the detail records. */
  bookSearches: ["books", "search"] as const,
  bookSearch: (params: object) => ["books", "search", params] as const,
  book: (id: number) => ["books", "detail", id] as const,
  stats: ["stats"] as const,
  genres: ["genres"] as const,
  genreList: (scope: "all" | "active") => ["genres", "list", scope] as const,
  genreSearch: (term: string) => ["genres", "search", term] as const,
  topGenres: ["genres", "top"] as const,

  /** Everything about the signed-in member's borrowing. */
  loans: ["loans"] as const,
  fines: ["fines"] as const,
  /** Not under `fines`: settling a fine doesn't change the rules. */
  finePolicy: ["fine-policy"] as const,
  mySubscription: ["subscriptions", "me"] as const,
  subscriptions: ["subscriptions"] as const,
  plans: ["plans"] as const,
  payments: ["payments"] as const,
  users: ["users"] as const,
};

/**
 * How long each kind of data counts as fresh. Every mutation invalidates what it touches, so
 * these only bound how stale another user's edits can look.
 */
export const staleTimes = {
  /** Searches and dashboard totals. */
  default: 30_000,
  book: 60_000,
  /** Genres change rarely and every genre mutation invalidates them. */
  genres: 5 * 60_000,
  /** Library rules change with a deploy, if ever. */
  policy: 60 * 60_000,
} as const;

/** Per-prefix defaults, so individual queries don't have to repeat their stale time. */
export function applyQueryDefaults(queryClient: QueryClient) {
  queryClient.setQueryDefaults(["books", "detail"], { staleTime: staleTimes.book });
  queryClient.setQueryDefaults(queryKeys.genres, { staleTime: staleTimes.genres });
}
