"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { queryOptions, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { booksApi, genresApi } from "@/lib/api/endpoints";
import { ApiError } from "@/lib/api/client";
import type { BookResponse, GenreResponse, PageResponse } from "@/lib/api/types";
import { useSession } from "@/lib/auth/use-session";
import { queryKeys, staleTimes } from "@/lib/query-config";

export { queryKeys, staleTimes };

/** Large enough to load a whole catalogue's genre tree in one request. */
const GENRE_PAGE = { page: 0, size: 500, sort: "displayOrder,asc" };

// Stable reference: TanStack Query re-runs `select` whenever the function identity changes.
const selectContent = <T,>(page: PageResponse<T>) => page.content;

/**
 * All genres for pickers and the genre tree.
 * Staff see every genre (GET /api/genres); members see active ones (GET /api/genres/active).
 */
export function useGenres(scope?: "all" | "active") {
  const { canManage, status } = useSession();
  const resolved = scope ?? (canManage ? "all" : "active");
  return useQuery({
    queryKey: queryKeys.genreList(resolved),
    queryFn: () => (resolved === "all" ? genresApi.all(GENRE_PAGE) : genresApi.active(GENRE_PAGE)),
    select: selectContent<GenreResponse>,
    enabled: status === "authenticated",
    staleTime: staleTimes.genres,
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
