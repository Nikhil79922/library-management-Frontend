"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { BookPlus, LayoutGrid, List, Search, SlidersHorizontal, X } from "lucide-react";
import { booksApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import type { BookSearchParams } from "@/lib/api/types";
import { queryKeys, useDebounced, useGenreOptions } from "@/lib/hooks";
import { useSession } from "@/lib/auth/use-session";
import { cn, formatDate, formatNumber } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { Pagination } from "@/components/ui/pagination";
import { BookCard, BookGrid, BookGridSkeleton, BookList, BookRow } from "@/components/book/book-bits";

const PAGE_SIZE = 20;

const SORTS = [
  { value: "title,asc", label: "Title, A to Z" },
  { value: "title,desc", label: "Title, Z to A" },
  { value: "author,asc", label: "Author, A to Z" },
  { value: "createdAt,desc", label: "Recently added" },
  { value: "publishedDate,desc", label: "Newest publications" },
  { value: "publishedDate,asc", label: "Oldest publications" },
  { value: "availableCopies,desc", label: "Most copies available" },
  { value: "price,asc", label: "Price, low to high" },
  { value: "price,desc", label: "Price, high to low" },
];

/** Filters held in the URL. Keys match the backend's query parameters where possible. */
const FILTER_KEYS = [
  "genreId",
  "language",
  "author",
  "publisher",
  "minPrice",
  "maxPrice",
  "publishedAfter",
  "publishedBefore",
  "minPages",
  "maxPages",
  "status",
] as const;
type FilterKey = (typeof FILTER_KEYS)[number];
type Filters = Partial<Record<FilterKey, string>>;

const num = (v: string | null | undefined) => (v && !Number.isNaN(Number(v)) ? Number(v) : undefined);

export function Catalogue() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { canManage } = useSession();
  const { options: genreOptions } = useGenreOptions();

  const [query, setQuery] = useState(params.get("q") ?? "");
  const debouncedQuery = useDebounced(query.trim(), 350);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const page = Math.max(0, (num(params.get("page")) ?? 1) - 1);
  const sort = SORTS.some((s) => s.value === params.get("sort")) ? params.get("sort")! : "title,asc";
  const view = params.get("view") === "list" ? "list" : "grid";
  const filters: Filters = useMemo(() => {
    const f: Filters = {};
    for (const k of FILTER_KEYS) {
      const v = params.get(k);
      if (v) f[k] = v;
    }
    return f;
  }, [params]);

  const update = (patch: Record<string, string | null | undefined>, resetPage = true) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === undefined || v === "") next.delete(k);
      else next.set(k, v);
    }
    if (resetPage) next.delete("page");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  // Push the debounced search term into the URL.
  useEffect(() => {
    if ((params.get("q") ?? "") !== debouncedQuery) update({ q: debouncedQuery });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQuery]);

  // Members only ever see active books. Staff choose.
  const status = canManage ? (filters.status ?? "active") : "active";

  const searchParams: BookSearchParams = {
    searchTerm: params.get("q") ?? undefined,
    genreId: num(filters.genreId),
    language: filters.language,
    author: filters.author,
    publisher: filters.publisher,
    minPrice: num(filters.minPrice),
    maxPrice: num(filters.maxPrice),
    publishedAfter: filters.publishedAfter,
    publishedBefore: filters.publishedBefore,
    minPages: num(filters.minPages),
    maxPages: num(filters.maxPages),
    active: status === "all" ? undefined : status === "active",
    page,
    size: PAGE_SIZE,
    sort,
  };

  const result = useQuery({
    queryKey: queryKeys.bookSearch(searchParams),
    queryFn: ({ signal }) => booksApi.search(searchParams, signal),
    placeholderData: keepPreviousData,
  });

  const genreName = (id?: string) => genreOptions.find((g) => String(g.id) === id)?.name ?? `Genre ${id}`;
  const chips: Array<{ key: FilterKey; label: string }> = [];
  if (filters.genreId) chips.push({ key: "genreId", label: genreName(filters.genreId) });
  if (filters.language) chips.push({ key: "language", label: `Language: ${filters.language}` });
  if (filters.author) chips.push({ key: "author", label: `Author: ${filters.author}` });
  if (filters.publisher) chips.push({ key: "publisher", label: `Publisher: ${filters.publisher}` });
  if (filters.minPrice) chips.push({ key: "minPrice", label: `Price from ${filters.minPrice}` });
  if (filters.maxPrice) chips.push({ key: "maxPrice", label: `Price up to ${filters.maxPrice}` });
  if (filters.publishedAfter) chips.push({ key: "publishedAfter", label: `Published after ${formatDate(filters.publishedAfter)}` });
  if (filters.publishedBefore) chips.push({ key: "publishedBefore", label: `Published before ${formatDate(filters.publishedBefore)}` });
  if (filters.minPages) chips.push({ key: "minPages", label: `${filters.minPages}+ pages` });
  if (filters.maxPages) chips.push({ key: "maxPages", label: `Up to ${filters.maxPages} pages` });
  if (canManage && filters.status && filters.status !== "active")
    chips.push({ key: "status", label: filters.status === "inactive" ? "Withdrawn only" : "Active and withdrawn" });

  const applyFilters = (f: Filters) => {
    const patch: Record<string, string | undefined> = {};
    for (const k of FILTER_KEYS) patch[k] = f[k];
    update(patch);
    setFiltersOpen(false);
  };
  // Remount on URL change so the draft resets to the applied filters.
  const panelKey = JSON.stringify(filters);
  const panelProps = { filters, canManage, genreOptions, onApply: applyFilters };

  return (
    <>
      <PageHeader
        title="Catalogue"
        description="Search across titles, authors, ISBNs and publishers."
        actions={
          canManage ? (
            <ButtonLink href="/books/new">
              <BookPlus className="size-4" /> Add a book
            </ButtonLink>
          ) : undefined
        }
      />

      {/* The filter column needs room: below xl (sidebar + 15rem filters) it moves into a dialog. */}
      <div className="grid gap-10 xl:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="hidden xl:block" aria-label="Filters">
          <div className="sticky top-8">
            <FilterPanel key={panelKey} {...panelProps} />
          </div>
        </aside>

        <div className="min-w-0">
          {/* Toolbar: search on its own row on phones, then Filters + Sort sharing the next row. */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <label htmlFor="catalogue-search" className="sr-only">
                Search the catalogue
              </label>
              <Input
                id="catalogue-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Title, author, ISBN or publisher"
                className="h-11 pl-9"
              />
            </div>
            <div className="flex min-w-0 items-center gap-2">
              <Button variant="secondary" className="h-11 flex-1 sm:flex-none xl:hidden" onClick={() => setFiltersOpen(true)}>
                <SlidersHorizontal className="size-4" /> Filters
                {chips.length > 0 && (
                  <span className="rounded-full bg-green px-1.5 text-xs text-on-green tnum">{chips.length}</span>
                )}
              </Button>
              <label htmlFor="catalogue-sort" className="sr-only">
                Sort by
              </label>
              <Select
                id="catalogue-sort"
                value={sort}
                onChange={(e) => update({ sort: e.target.value })}
                containerClassName="flex-1 sm:flex-none"
                className="h-11 sm:w-auto sm:min-w-48"
              >
                {SORTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
              <div className="hidden h-11 shrink-0 rounded-md border border-rule-strong p-0.75 sm:flex" role="group" aria-label="Layout">
                {(["grid", "list"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => update({ view: v === "grid" ? null : v }, false)}
                    aria-pressed={view === v}
                    aria-label={v === "grid" ? "Cover grid" : "List"}
                    className={cn(
                      // Same 44px row height as the search and sort controls; on touch the ::after layer
                      // extends each button's tap area over the group's padding.
                      "relative inline-flex w-9 items-center justify-center rounded transition-colors pointer-coarse:w-11 pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-1",
                      view === v ? "bg-ink text-paper" : "text-muted hover:text-ink",
                    )}
                  >
                    {v === "grid" ? <LayoutGrid className="size-4" /> : <List className="size-4" />}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Active filters */}
          <div className="mt-4 flex min-h-7 flex-wrap items-center gap-2" aria-live="polite">
            <p className="mr-1 text-sm text-muted tnum">
              {result.data ? `${formatNumber(result.data.totalElements)} book${result.data.totalElements === 1 ? "" : "s"}` : " "}
            </p>
            <AnimatePresence initial={false}>
              {chips.map((c) => (
                <motion.button
                  key={c.key}
                  layout
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  type="button"
                  onClick={() => update({ [c.key]: null })}
                  // 40px pills on touch, plus a 2px ::after margin so the tap area reaches 44px
                  // without overlapping the next row (rows are 8px apart).
                  className="relative inline-flex min-h-7 min-w-0 max-w-full items-center gap-1.5 rounded-full border border-rule-strong bg-surface py-1 pl-3 pr-2 text-xs text-ink-soft hover:border-ink-soft pointer-coarse:min-h-10 pointer-coarse:pl-3.5 pointer-coarse:pr-3 pointer-coarse:text-sm pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-0.5"
                  aria-label={`Remove filter: ${c.label}`}
                >
                  <span className="truncate">{c.label}</span>
                  <X className="size-3 shrink-0 pointer-coarse:size-3.5" aria-hidden="true" />
                </motion.button>
              ))}
            </AnimatePresence>
            {chips.length > 1 && (
              <button
                type="button"
                onClick={() => update(Object.fromEntries(FILTER_KEYS.map((k) => [k, null])))}
                className="inline-flex items-center text-xs font-medium text-green underline-offset-4 hover:underline pointer-coarse:min-h-11 pointer-coarse:px-2 pointer-coarse:text-sm"
              >
                Clear all
              </button>
            )}
          </div>

          <div className={cn("mt-6 transition-opacity duration-200", result.isPlaceholderData && "opacity-60")}>
            {result.isPending ? (
              <BookGridSkeleton />
            ) : result.isError ? (
              <EmptyState
                title="Couldn't load the catalogue"
                description={errorMessage(result.error)}
                action={<Button variant="secondary" onClick={() => result.refetch()}>Try again</Button>}
              />
            ) : result.data.empty ? (
              <EmptyState
                title={chips.length || params.get("q") ? "No books match" : "No books yet"}
                description={
                  chips.length || params.get("q")
                    ? "Try a shorter search or remove a filter."
                    : canManage
                      ? "Add the first book to start the catalogue."
                      : "Books will appear here once staff add them."
                }
                action={
                  chips.length || params.get("q") ? (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setQuery("");
                        update({ q: null, ...Object.fromEntries(FILTER_KEYS.map((k) => [k, null])) });
                      }}
                    >
                      Clear search and filters
                    </Button>
                  ) : canManage ? (
                    <ButtonLink href="/books/new">Add a book</ButtonLink>
                  ) : undefined
                }
              />
            ) : view === "grid" ? (
              <BookGrid>
                {result.data.content.map((b, i) => (
                  <BookCard key={b.id} book={b} priority={i < 5} />
                ))}
              </BookGrid>
            ) : (
              <BookList>
                {result.data.content.map((b) => (
                  <BookRow key={b.id} book={b} />
                ))}
              </BookList>
            )}

            {result.data && (
              <Pagination
                page={result.data.page}
                totalPages={result.data.totalPages}
                totalElements={result.data.totalElements}
                size={result.data.size}
                noun={["book", "books"]}
                onPageChange={(p) => {
                  update({ page: p === 0 ? null : String(p + 1) }, false);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            )}
          </div>
        </div>
      </div>

      <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
        <DialogContent title="Filters">
          <FilterPanel key={panelKey} {...panelProps} stickySubmit />
        </DialogContent>
      </Dialog>
    </>
  );
}

function FilterPanel({
  filters,
  canManage,
  genreOptions,
  onApply,
  stickySubmit,
}: {
  filters: Filters;
  canManage: boolean;
  genreOptions: Array<{ id: number; name: string; depth: number; active: boolean }>;
  onApply: (f: Filters) => void;
  /** In the dialog the form scrolls on small screens, so keep "Apply filters" in view. */
  stickySubmit?: boolean;
}) {
  const [draft, setDraft] = useState<Filters>(filters);
  const set = (k: FilterKey, v: string) => setDraft((d) => ({ ...d, [k]: v }));

  // Select-type filters apply immediately; text/number ranges apply on submit.
  const applyNow = (k: FilterKey, v: string) => onApply({ ...draft, [k]: v });

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        onApply(draft);
      }}
    >
      <Field label="Genre">
        <Select value={draft.genreId ?? ""} onChange={(e) => applyNow("genreId", e.target.value)}>
          <option value="">All genres</option>
          {genreOptions.map((g) => (
            <option key={g.id} value={g.id}>
              {" ".repeat(g.depth * 2)}
              {g.name}
              {!g.active ? " (inactive)" : ""}
            </option>
          ))}
        </Select>
      </Field>

      {canManage && (
        <Field label="Status">
          <Select value={draft.status ?? "active"} onChange={(e) => applyNow("status", e.target.value === "active" ? "" : e.target.value)}>
            <option value="active">Active</option>
            <option value="inactive">Withdrawn</option>
            <option value="all">Active and withdrawn</option>
          </Select>
        </Field>
      )}

      <Field label="Language" hint="Exact match, e.g. English">
        <Input value={draft.language ?? ""} onChange={(e) => set("language", e.target.value)} />
      </Field>
      <Field label="Author">
        <Input value={draft.author ?? ""} onChange={(e) => set("author", e.target.value)} />
      </Field>
      <Field label="Publisher">
        <Input value={draft.publisher ?? ""} onChange={(e) => set("publisher", e.target.value)} />
      </Field>

      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-ink-soft">Price</legend>
        <div className="grid grid-cols-2 gap-2">
          <Input aria-label="Minimum price" type="number" min={0} step="0.01" placeholder="Min" value={draft.minPrice ?? ""} onChange={(e) => set("minPrice", e.target.value)} />
          <Input aria-label="Maximum price" type="number" min={0} step="0.01" placeholder="Max" value={draft.maxPrice ?? ""} onChange={(e) => set("maxPrice", e.target.value)} />
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-ink-soft">Pages</legend>
        <div className="grid grid-cols-2 gap-2">
          <Input aria-label="Minimum pages" type="number" min={1} placeholder="Min" value={draft.minPages ?? ""} onChange={(e) => set("minPages", e.target.value)} />
          <Input aria-label="Maximum pages" type="number" min={1} placeholder="Max" value={draft.maxPages ?? ""} onChange={(e) => set("maxPages", e.target.value)} />
        </div>
      </fieldset>

      {/* Visible From/To labels: empty date inputs show no placeholder on iOS, so the two would look identical. */}
      <fieldset className="space-y-2">
        <legend className="mb-1.5 text-sm font-medium text-ink-soft">Published</legend>
        <label className="flex items-center gap-3">
          <span className="w-9 shrink-0 text-xs text-muted">From</span>
          <Input aria-label="Published on or after" type="date" value={draft.publishedAfter ?? ""} onChange={(e) => set("publishedAfter", e.target.value)} />
        </label>
        <label className="flex items-center gap-3">
          <span className="w-9 shrink-0 text-xs text-muted">To</span>
          <Input aria-label="Published on or before" type="date" value={draft.publishedBefore ?? ""} onChange={(e) => set("publishedBefore", e.target.value)} />
        </label>
      </fieldset>

      <div className={cn(stickySubmit && "sticky bottom-0 -mb-1 border-t border-rule bg-surface pb-1 pt-4")}>
        <Button type="submit" variant={stickySubmit ? "primary" : "secondary"} className="w-full">
          Apply filters
        </Button>
      </div>
    </form>
  );
}
