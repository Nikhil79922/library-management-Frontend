"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { queryOptions, useQueries, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { allPages, booksApi, finesApi, genresApi, loansApi, subscriptionsApi } from "@/lib/api/endpoints";
import { ApiError } from "@/lib/api/client";
import type { BookResponse, FinePolicy, GenreResponse, PageResponse } from "@/lib/api/types";
import { useSession } from "@/lib/auth/use-session";
import { queryKeys, staleTimes } from "@/lib/query-config";

export { queryKeys, staleTimes };

/**
 * All genres for pickers and the genre tree.
 * Staff see every genre (GET /api/genres); members see active ones (GET /api/genres/active).
 */
export function useGenres(scope?: "all" | "active") {
  const { canManage, status } = useSession();
  const resolved = scope ?? (canManage ? "all" : "active");
  return useQuery({
    queryKey: queryKeys.genreList(resolved),
    queryFn: () => allPages((page, size) => genresApi[resolved]({ page, size, sort: "displayOrder,asc" })),
    enabled: status === "authenticated",
    staleTime: staleTimes.genres,
  });
}

/* ---------------- Membership, loans, fines ---------------- */

/** The member's active subscription, or null when they have none (the API answers 404). */
export function useMySubscription() {
  const { status } = useSession();
  return useQuery({
    queryKey: queryKeys.mySubscription,
    queryFn: () =>
      subscriptionsApi.mine().catch((err) => {
        if (err instanceof ApiError && err.status === 404) return null;
        throw err;
      }),
    enabled: status === "authenticated",
  });
}

export function useMyFineSummary() {
  const { status } = useSession();
  return useQuery({ queryKey: [...queryKeys.fines, "me", "summary"], queryFn: finesApi.mySummary, enabled: status === "authenticated" });
}

/** The backend's own defaults, shown until it answers. */
export const DEFAULT_POLICY: FinePolicy = { finePerDay: 5, maxOverdueFine: 500, renewalExtensionDays: 7, maxRenewals: 2, paymentMinutes: 30 };

/** Late fees, renewals and payment time. Staff can change them, so no page should spell the numbers out. */
export function useFinePolicy(): FinePolicy {
  const { status } = useSession();
  const { data } = useQuery({
    queryKey: queryKeys.finePolicy,
    queryFn: finesApi.policy,
    enabled: status === "authenticated",
    staleTime: staleTimes.policy,
  });
  return data ?? DEFAULT_POLICY;
}

/** Loans still out: on time or overdue. */
export function useMyOpenLoans() {
  const { status } = useSession();
  return useQuery({
    queryKey: [...queryKeys.loans, "me", "open"],
    queryFn: async () => {
      const q = { page: 0, size: 50, sort: "dueDate,asc" };
      const [out, late] = await Promise.all([loansApi.mine("CHECKED_OUT", q), loansApi.mine("OVERDUE", q)]);
      return [...late.content, ...out.content];
    },
    enabled: status === "authenticated",
  });
}

/** Loans carry only a bookId; this resolves the books behind a page of them, sharing the detail cache. */
export function useBooksById(ids: number[]): Map<number, BookResponse> {
  const unique = [...new Set(ids)];
  return useQueries({
    queries: unique.map((id) => bookQueryOptions(id)),
    combine: (results) => new Map(results.flatMap((r) => (r.data ? [[r.data.id, r.data] as const] : []))),
  });
}

/* ---------------- Books ---------------- */

export function bookQueryOptions(id: number) {
  return queryOptions({
    queryKey: queryKeys.book(id),
    queryFn: () => booksApi.byId(id),
    staleTime: staleTimes.book,
  });
}

/**
 * The freshest copy of a book in any cached search page. Search results carry the full
 * BookResponse, so a card click can render the detail page from it immediately.
 */
function bookFromSearches(queryClient: QueryClient, id: number) {
  let found: { book: BookResponse; updatedAt: number } | undefined;
  for (const query of queryClient.getQueryCache().findAll({ queryKey: queryKeys.bookSearches })) {
    const book = (query.state.data as PageResponse<BookResponse> | undefined)?.content?.find((b) => b.id === id);
    if (book && (!found || query.state.dataUpdatedAt > found.updatedAt)) found = { book, updatedAt: query.state.dataUpdatedAt };
  }
  return found;
}

/**
 * A single book. Seeded from cached search results (catalogue, dashboard) so navigating from a
 * card shows the record at once with no skeleton; it refetches in the background only when that
 * copy is older than `staleTimes.book`.
 */
export function useBook(id: number | null) {
  const queryClient = useQueryClient();
  return useQuery({
    ...bookQueryOptions(id ?? 0),
    enabled: id !== null,
    initialData: () => (id === null ? undefined : bookFromSearches(queryClient, id)?.book),
    initialDataUpdatedAt: () => (id === null ? undefined : bookFromSearches(queryClient, id)?.updatedAt),
  });
}

/**
 * Warm a book's detail query on hover/focus intent (e.g. a link whose data isn't in a cached
 * search page). Does nothing if fresh data is already cached.
 */
export function usePrefetchBook() {
  const queryClient = useQueryClient();
  return useCallback(
    (id: number) => {
      if (bookFromSearches(queryClient, id)) return;
      void queryClient.prefetchQuery(bookQueryOptions(id));
    },
    [queryClient],
  );
}

export interface GenreNode extends GenreResponse {
  children: GenreNode[];
  depth: number;
}

/** Build a tree from the flat list using parentGenreId. Orphans become roots. */
export function buildGenreTree(genres: GenreResponse[]): GenreNode[] {
  const byId = new Map<number, GenreNode>();
  for (const g of genres) byId.set(g.id, { ...g, children: [], depth: 0 });
  const roots: GenreNode[] = [];
  for (const node of byId.values()) {
    const parent = node.parentGenreId != null ? byId.get(node.parentGenreId) : undefined;
    if (parent && parent !== node) parent.children.push(node);
    else roots.push(node);
  }
  const sort = (list: GenreNode[], depth: number) => {
    list.sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
    for (const n of list) {
      n.depth = depth;
      sort(n.children, depth + 1);
    }
  };
  sort(roots, 0);
  return roots;
}

export function flattenTree(nodes: GenreNode[]): GenreNode[] {
  const out: GenreNode[] = [];
  const walk = (list: GenreNode[]) => {
    for (const n of list) {
      out.push(n);
      walk(n.children);
    }
  };
  walk(nodes);
  return out;
}

export function useGenreOptions(scope?: "all" | "active") {
  const query = useGenres(scope);
  const options = useMemo(() => flattenTree(buildGenreTree(query.data ?? [])), [query.data]);
  return { ...query, options };
}

export function useDebounced<T>(value: T, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

/**
 * Map backend `fieldsErrors` (ValidationResponse) onto react-hook-form fields.
 * Returns true if at least one field error was applied.
 */
export function applyFieldErrors<T extends FieldValues>(
  err: unknown,
  setError: UseFormSetError<T>,
  known: readonly string[],
  aliases: Record<string, string> = {},
): boolean {
  if (!(err instanceof ApiError)) return false;
  let applied = false;
  for (const [field, message] of Object.entries(err.fieldErrors)) {
    const target = aliases[field] ?? field;
    if (known.includes(target)) {
      setError(target as Path<T>, { type: "server", message });
      applied = true;
    }
  }
  return applied;
}
