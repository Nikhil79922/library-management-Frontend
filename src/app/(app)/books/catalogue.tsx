"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { BookPlus, FileUp, LayoutGrid, List, Pencil, Search, SlidersHorizontal, Table2, X } from "lucide-react";
import { booksApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import type { BookResponse, BookSearchParams } from "@/lib/api/types";
import { flattenTree, queryKeys, useDebounced, useGenreOptions } from "@/lib/hooks";
import { useSession } from "@/lib/auth/use-session";
import { scrollToTopOf } from "@/lib/scroll";
import { cn, formatDate, formatNumber, formatPrice, formatYear, plural } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { DataTable, SearchInput, Toolbar, TwoLine, type Column } from "@/components/ui/data-table";
import { EmptyState, PageHeader, Panel } from "@/components/ui/misc";
import { Pagination } from "@/components/ui/pagination";
import { FilterTabs } from "@/components/library/listing";
import { BookCard, BookGrid, BookGridSkeleton, BookList, BookRow, BookStatusBadge, ShelfStatus } from "@/components/book/book-bits";
import { BookCover } from "@/components/book/book-cover";
import { useCalm } from "@/components/shell/calm";
import { CoverSource } from "@/components/motion/cover-morph";

const PAGE_SIZE = 20;

/* Each field the catalogue sorts by, both ways, so the table's column headings can turn the order round. */
const SORTS = [
  { value: "title,asc", label: "Title, A to Z" },
  { value: "title,desc", label: "Title, Z to A" },
  { value: "author,asc", label: "Author, A to Z" },
  { value: "author,desc", label: "Author, Z to A" },
  { value: "createdAt,desc", label: "Recently added" },
  { value: "createdAt,asc", label: "First added" },
  { value: "publishedDate,desc", label: "Newest publications" },
  { value: "publishedDate,asc", label: "Oldest publications" },
  { value: "availableCopies,desc", label: "Most copies available" },
  { value: "availableCopies,asc", label: "Fewest copies available" },
  { value: "price,asc", label: "Price, low to high" },
  { value: "price,desc", label: "Price, high to low" },
];

const NEWEST: BookSearchParams = { active: true, page: 0, size: 10, sort: "createdAt,desc" };

/** Members sort by what helps them choose a book to borrow. */
const MEMBER_SORTS = [
  { value: "title,asc", label: "Title, A to Z" },
  { value: "title,desc", label: "Title, Z to A" },
  { value: "author,asc", label: "Author, A to Z" },
  { value: "author,desc", label: "Author, Z to A" },
  { value: "createdAt,desc", label: "Recently added" },
  { value: "publishedDate,desc", label: "Newest publications" },
  { value: "publishedDate,asc", label: "Oldest publications" },
  { value: "availableCopies,desc", label: "Most copies on the shelf" },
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

const STATUS_TABS = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Withdrawn" },
  { value: "all", label: "All" },
] as const;
type StatusTab = (typeof STATUS_TABS)[number]["value"];

/** Staff read the catalogue as a table by default; members browse covers. */
type View = "table" | "grid" | "list";

const num = (v: string | null | undefined) => (v && !Number.isNaN(Number(v)) ? Number(v) : undefined);

const columns: Column<BookResponse>[] = [
  {
    key: "title",
    header: "Title",
    sort: "title",
    cell: (b) => (
      <div className="flex min-w-0 items-center gap-3">
        <div aria-hidden="true" className={cn("w-7 shrink-0", !b.active && "opacity-60 saturate-50")}>
          <BookCover title={b.title} author={b.author} seed={`${b.title}|${b.isbn}`} coverImageUrl={b.coverImageUrl} />
        </div>
        <TwoLine
          className="max-w-[22rem]"
          primary={
            <Link
              href={`/books/${b.id}`}
              className="underline-offset-2 transition-colors hover:text-accent hover:underline pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center"
            >
              {b.title}
            </Link>
          }
          secondary={b.author}
        />
      </div>
    ),
  },
  { key: "isbn", header: "ISBN", cell: (b) => <span className="font-mono text-[0.8125rem] text-muted tnum">{b.isbn}</span> },
  { key: "genre", header: "Genre", cell: (b) => <span className="block max-w-[10rem] truncate">{b.genreName}</span> },
  { key: "language", header: "Language", cell: (b) => b.language },
  {
    key: "published",
    header: "Published",
    sort: "publishedDate",
    firstDir: "desc",
    cell: (b) => <span className="tnum">{formatYear(b.publishedDate) || "—"}</span>,
  },
  {
    key: "copies",
    header: "Available",
    sort: "availableCopies",
    firstDir: "desc",
    align: "right",
    cell: (b) => (
      <span className="whitespace-nowrap">
        <span className={cn("font-medium", b.availableCopies === 0 ? "text-danger" : "text-ink")}>{b.availableCopies}</span>
        <span className="text-muted"> / {b.totalCopies}</span>
      </span>
    ),
  },
  { key: "price", header: "Price", sort: "price", align: "right", cell: (b) => formatPrice(b.price) },
  { key: "status", header: "Status", className: "w-36", cell: (b) => <BookStatusBadge book={b} /> },
];

export function Catalogue() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { canManage } = useSession();
  const { options: genreOptions } = useGenreOptions();

  const [query, setQuery] = useState(params.get("q") ?? "");
  const debouncedQuery = useDebounced(query.trim(), 350);
  const [filtersOpen, setFiltersOpen] = useState(false);
  /** Members, from the sm breakpoint: the detailed filters open in place under the toolbar. */
  const [panelOpen, setPanelOpen] = useState(false);
  const listTop = useRef<HTMLDivElement>(null);

  // The search in the header can land here with a new ?q= while this page was kept alive in the
  // background: show the reader's words in the field rather than the last ones typed here.
  const urlQuery = params.get("q") ?? "";
  const [seenQuery, setSeenQuery] = useState(urlQuery);
  if (urlQuery !== seenQuery) {
    setSeenQuery(urlQuery);
    if (!canManage && urlQuery !== debouncedQuery) setQuery(urlQuery);
  }

  const page = Math.max(0, (num(params.get("page")) ?? 1) - 1);
  const sorts = canManage ? SORTS : MEMBER_SORTS;
  const sort = sorts.some((s) => s.value === params.get("sort")) ? params.get("sort")! : "title,asc";
  const viewParam = params.get("view");
  const view: View = canManage ? (viewParam === "grid" ? "grid" : "table") : viewParam === "list" ? "list" : "grid";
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
  const status: StatusTab = canManage ? (filters.status === "inactive" || filters.status === "all" ? filters.status : "active") : "active";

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

  // Members: the newest books, for the shelf at the top of the catalogue (and its count of everything).
  const featured = useQuery({
    queryKey: queryKeys.bookSearch(NEWEST),
    queryFn: ({ signal }) => booksApi.search(NEWEST, signal),
    enabled: !canManage,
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
  // Staff see the status as tabs over the list, so it needs no chip of its own.

  const searching = chips.length > 0 || !!params.get("q");
  const clearAll = () => {
    setQuery("");
    update({ q: null, ...Object.fromEntries(FILTER_KEYS.filter((k) => k !== "status").map((k) => [k, null])) });
  };

  const applyFilters = (f: Filters) => {
    const patch: Record<string, string | undefined> = {};
    for (const k of FILTER_KEYS) patch[k] = f[k];
    update(patch);
    setFiltersOpen(false);
  };
  // Remount on URL change so the draft resets to the applied filters.
  const panelKey = JSON.stringify(filters);
  const panelProps = { filters, genreOptions, onApply: applyFilters };

  const onlyWithdrawn = canManage && status === "inactive";
  const empty = {
    title: searching ? "No books match" : onlyWithdrawn ? "No withdrawn books" : "No books yet",
    description: searching
      ? "Try a shorter search or remove a filter."
      : onlyWithdrawn
        ? "Books you withdraw from the catalogue are kept here, hidden from members."
        : canManage
          ? "Add the first book to start the catalogue."
          : "Books will appear here once staff add them.",
    action: searching ? (
      <Button variant="secondary" onClick={clearAll}>
        Clear search and filters
      </Button>
    ) : canManage && !onlyWithdrawn ? (
      <ButtonLink href="/books/new">Add a book</ButtonLink>
    ) : undefined,
  };

  const count = result.data ? `${formatNumber(result.data.totalElements)} book${result.data.totalElements === 1 ? "" : "s"}` : " ";

  const search = (className: string) => (
    <SearchInput
      id="catalogue-search"
      label="Search the catalogue"
      placeholder="Title, author, ISBN or publisher"
      value={query}
      onChange={(e) => setQuery(e.target.value)}
      className={className}
    />
  );

  const sortSelect = (
    <>
      <label htmlFor="catalogue-sort" className="sr-only">
        Sort by
      </label>
      <Select id="catalogue-sort" value={sort} onChange={(e) => update({ sort: e.target.value })} containerClassName="min-w-0 flex-1 sm:w-52 sm:flex-none">
        {sorts.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </Select>
    </>
  );

  const filtersButton = (className?: string) => (
    <Button variant="secondary" className={cn("shrink-0", className)} onClick={() => setFiltersOpen(true)}>
      <SlidersHorizontal className="size-4" /> Filters
      {chips.length > 0 && <span className="rounded-full bg-accent px-1.5 text-xs leading-5 text-on-accent tnum">{chips.length}</span>}
    </Button>
  );

  const chipRow = (
    <ChipRow
      count={count}
      chips={chips}
      onRemove={(k) => update({ [k]: null })}
      onClear={clearAll}
    />
  );

  const paging = result.data && result.data.totalElements > 0 && (
    <Pagination
      page={result.data.page}
      totalPages={result.data.totalPages}
      totalElements={result.data.totalElements}
      size={result.data.size}
      noun={["book", "books"]}
      onPageChange={(p) => {
        update({ page: p === 0 ? null : String(p + 1) }, false);
        scrollToTopOf(listTop.current);
      }}
    />
  );

  const grid =
    result.isPending ? (
      <BookGridSkeleton cols="shelf" count={12} />
    ) : result.isError ? (
      <EmptyState
        title="Couldn't load the catalogue"
        description={errorMessage(result.error)}
        action={<Button variant="secondary" onClick={() => result.refetch()}>Try again</Button>}
      />
    ) : result.data.empty ? (
      <EmptyState {...empty} />
    ) : view === "list" ? (
      <BookList>
        {result.data.content.map((b, i) => (
          <BookRow key={b.id} book={b} index={i} />
        ))}
      </BookList>
    ) : (
      <BookGrid cols="shelf">
        {result.data.content.map((b, i) => (
          <BookCard key={b.id} book={b} index={i} priority={i < 6} />
        ))}
      </BookGrid>
    );

  const dialog = (
    <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
      <DialogContent title="Filters">
        <FilterPanel key={panelKey} {...panelProps} stickySubmit />
      </DialogContent>
    </Dialog>
  );

  /* ---------------- Staff: a table of records, or covers ---------------- */
  if (canManage) {
    const staffToolbar = (
      <div className="space-y-3">
        <Toolbar
          className="items-center"
          end={
            <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
              {sortSelect}
              <ViewSwitch
                value={view}
                options={[
                  { value: "table", label: "Table", icon: Table2 },
                  { value: "grid", label: "Cover grid", icon: LayoutGrid },
                ]}
                onChange={(v) => update({ view: v === "table" ? null : v }, false)}
              />
            </div>
          }
        >
          {search("w-full sm:w-80")}
          <label htmlFor="catalogue-genre" className="sr-only">
            Genre
          </label>
          <Select
            id="catalogue-genre"
            value={filters.genreId ?? ""}
            onChange={(e) => update({ genreId: e.target.value })}
            containerClassName="min-w-0 flex-1 sm:w-48 sm:flex-none"
          >
            <option value="">All genres</option>
            {genreOptions.map((g) => (
              <option key={g.id} value={g.id}>
                {"\u2002".repeat(g.depth * 2)}
                {g.name}
                {!g.active ? " (inactive)" : ""}
              </option>
            ))}
          </Select>
          {filtersButton()}
        </Toolbar>
        {chipRow}
      </div>
    );

    return (
      <>
        <PageHeader
          title="Catalogue"
          description="Search across titles, authors, ISBNs and publishers."
          actions={
            <>
              <ButtonLink href="/books/import" variant="secondary">
                <FileUp className="size-4" /> Import books
              </ButtonLink>
              <ButtonLink href="/books/new">
                <BookPlus className="size-4" /> Add a book
              </ButtonLink>
            </>
          }
        />

        <FilterTabs<StatusTab>
          id="catalogue-status"
          label="Status"
          className="mb-4"
          value={status}
          options={STATUS_TABS}
          onChange={(v) => update({ status: v === "active" ? null : v })}
        />

        {view === "table" ? (
          result.isError ? (
            <Panel className="overflow-hidden">
              <div className="border-b border-rule px-4 py-3 sm:px-5">{staffToolbar}</div>
              <EmptyState
                className="m-4 border-0"
                title="Couldn't load the catalogue"
                description={errorMessage(result.error)}
                action={<Button variant="secondary" onClick={() => result.refetch()}>Try again</Button>}
              />
            </Panel>
          ) : (
            <DataTable
              query={result}
              caption="Books in the catalogue"
              columns={columns}
              minWidth="min-w-[1000px]"
              sort={{ value: sort, onChange: (v) => update({ sort: v }) }}
              actions={(b) => (
                <ButtonLink href={`/books/${b.id}/edit`} size="xs" variant="ghost" aria-label={`Edit ${b.title}`}>
                  <Pencil className="size-3.5" /> Edit
                </ButtonLink>
              )}
              noun={["book", "books"]}
              empty={empty}
              toolbar={staffToolbar}
              onPageChange={(p) => update({ page: p === 0 ? null : String(p + 1) }, false)}
            />
          )
        ) : (
          <div ref={listTop} className="scroll-mt-20">
            <Panel className="px-4 py-3 sm:px-5">{staffToolbar}</Panel>
            <div className={cn("mt-6 transition-opacity duration-200", result.isPlaceholderData && "opacity-60")}>
              {grid}
              {paging}
            </div>
          </div>
        )}

        {dialog}
      </>
    );
  }

  /* ---------------- Members: search first, then the covers ---------------- */
  const byId = new Map(genreOptions.map((g) => [g.id, g]));
  const tops = genreOptions.filter((g) => g.depth === 0);
  const picked = filters.genreId ? byId.get(Number(filters.genreId)) : undefined;
  let shelf = picked;
  while (shelf && shelf.parentGenreId != null && byId.has(shelf.parentGenreId)) shelf = byId.get(shelf.parentGenreId)!;
  const sections = shelf ? flattenTree(shelf.children) : [];
  const urlTerm = params.get("q") ?? "";

  // The genre has its own row of chips, so the removable pills are for everything else.
  const detailChips = chips.filter((c) => c.key !== "genreId" || !picked);
  const pickGenre = (id: number | null) => update({ genreId: id === null ? null : String(id) });

  const memberSort = (
    <>
      <label htmlFor="catalogue-sort" className="sr-only">
        Sort by
      </label>
      <Select id="catalogue-sort" value={sort} onChange={(e) => update({ sort: e.target.value })} containerClassName="min-w-0 flex-1 sm:w-60 sm:flex-none">
        {MEMBER_SORTS.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </Select>
    </>
  );

  const filterCount = detailChips.length > 0 && (
    <>
      <span aria-hidden="true" className="rounded-full bg-accent px-1.5 text-xs leading-5 text-on-accent tnum">
        {detailChips.length}
      </span>
      <span className="sr-only">({detailChips.length} applied)</span>
    </>
  );

  const showEverything = () => {
    setQuery("");
    update({ q: null, ...Object.fromEntries(FILTER_KEYS.map((k) => [k, null])) });
  };

  const noResults = (() => {
    const filtered = detailChips.length > 0;
    // Books sit in a genre's sections, not under the genre itself: point to the sections.
    if (picked && !urlTerm && !filtered && picked.children.length > 0)
      return (
        <NoBooks
          title={`Nothing is shelved under ${picked.name} itself`}
          description={`Its books are in its sections. Choose one to see them.`}
          actions={flattenTree(picked.children)
            .slice(0, 6)
            .map((g) => (
              <Button key={g.id} variant="secondary" onClick={() => pickGenre(g.id)}>
                {g.name}
              </Button>
            ))}
        />
      );
    if (urlTerm || filtered || picked)
      return (
        <NoBooks
          title={urlTerm ? `No books match \u201c${urlTerm}\u201d` : "No books match these choices"}
          description={
            urlTerm && !filtered && !picked
              ? "Check the spelling, or try fewer words. A surname or one word of the title is enough."
              : "Try a shorter search, or remove a filter to see more."
          }
          actions={
            <>
              <Button onClick={showEverything}>{urlTerm && !filtered && !picked ? "Clear search" : "Show all books"}</Button>
              <ButtonLink href="/genres" variant="secondary">
                Browse genres
              </ButtonLink>
            </>
          }
        />
      );
    return <NoBooks title="The shelves are empty for now" description="Books will appear here as the library adds them." />;
  })();

  const memberResults = result.isPending ? (
    <BookGridSkeleton cols="browse" count={10} />
  ) : result.isError ? (
    <EmptyState
      title="Couldn't load the catalogue"
      description={errorMessage(result.error)}
      action={<Button variant="secondary" onClick={() => result.refetch()}>Try again</Button>}
    />
  ) : result.data.empty ? (
    noResults
  ) : view === "list" ? (
    <BookList>
      {result.data.content.map((b, i) => (
        <BookRow key={b.id} book={b} index={i} />
      ))}
    </BookList>
  ) : (
    <BookGrid cols="browse">
      {result.data.content.map((b, i) => (
        <BookCard key={b.id} book={b} index={i} priority={i < 5} />
      ))}
    </BookGrid>
  );

  const browsing = !urlTerm && detailChips.length === 0 && !filters.genreId && page === 0;
  const newest = featured.data?.content ?? [];
  const inCatalogue = featured.data?.totalElements;

  return (
    <>
      {/*
        The reading-room band, edge to edge under the header. Its colour is painted past its sides by a
        box-shadow (which never adds scroll width), clipped to the band's own height.
      */}
      <div className="relative -mt-7 bg-(--band) pb-8 pt-8 [--band:color-mix(in_oklab,var(--accent)_8%,var(--paper))] [box-shadow:0_0_0_50vw_var(--band)] [clip-path:inset(0_-50vw)] sm:-mt-10 sm:pb-10 sm:pt-12 short:-mt-5 short:pt-6 lg:pb-12 lg:pt-14 dark:[--band:color-mix(in_oklab,var(--accent)_7%,var(--paper))]">
        <div className="grid items-end gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_24rem] xl:gap-x-20">
          <div className="min-w-0">
            <div className="animate-rise [animation-duration:450ms]">
              <h1 className="font-heading text-[2.25rem] font-semibold leading-[1.05] tracking-[-0.025em] text-ink text-balance sm:text-[3rem] lg:text-[3.5rem]">
                Find your next book
              </h1>
              <p className="mt-3 max-w-[56ch] text-base leading-7 text-ink-soft sm:mt-4 sm:text-lg">
                {inCatalogue ? `${plural(inCatalogue, "book")} in the catalogue. ` : ""}Search by title, author, ISBN or publisher, or browse a genre.
              </p>
            </div>

            <form
              role="search"
              className="relative mt-6 max-w-3xl sm:mt-8"
              onSubmit={(e) => {
                e.preventDefault();
                update({ q: query.trim() });
                // Phones: put the keyboard away so the results can be seen.
                (document.activeElement as HTMLElement | null)?.blur();
              }}
            >
              <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted sm:left-5 sm:size-[1.375rem]" />
              <input
                id="catalogue-search"
                type="search"
                enterKeyHint="search"
                autoComplete="off"
                aria-label="Search the catalogue"
                placeholder="Title, author, ISBN or publisher"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className={cn(
                  query ? "pr-12" : "pr-4",
                  "h-14 w-full min-w-0 text-ellipsis rounded-lg border border-rule-strong bg-surface pl-12 text-base text-ink shadow-[0_1px_2px_rgba(21,32,27,0.06),0_10px_28px_-14px_rgba(21,32,27,0.28)] outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted/80 hover:border-muted/60 focus:border-accent focus:ring-[3px] focus:ring-accent/15 focus-visible:outline-none sm:h-16 sm:pl-14 sm:text-lg dark:shadow-[0_10px_28px_-14px_rgba(0,0,0,0.8)] [&::-webkit-search-cancel-button]:appearance-none",
                )}
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setQuery("");
                    update({ q: null });
                    document.getElementById("catalogue-search")?.focus();
                  }}
                  className="absolute right-2 top-1/2 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-md text-muted transition-colors hover:bg-sunk hover:text-ink pointer-coarse:size-11 sm:right-3"
                >
                  <X className="size-[1.125rem]" />
                </button>
              )}
            </form>

            {tops.length > 0 && (
              <div className="mt-5 sm:mt-6">
                <div role="group" aria-label="Genre" className="scroll-strip -mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
                  <GenreChip pressed={!filters.genreId} onClick={() => pickGenre(null)}>
                    All genres
                  </GenreChip>
                  {tops.map((g) => (
                    <GenreChip key={g.id} pressed={shelf?.id === g.id} onClick={() => pickGenre(picked?.id === g.id ? null : g.id)}>
                      {g.name}
                    </GenreChip>
                  ))}
                </div>
                {shelf && sections.length > 0 && (
                  <div className="mt-2 flex items-center gap-3">
                    <span className="hidden shrink-0 text-[0.8125rem] text-ink-soft sm:block">In {shelf.name}</span>
                    <div role="group" aria-label={`Sections of ${shelf.name}`} className="scroll-strip -mx-4 flex min-w-0 flex-1 gap-1.5 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
                      {sections.map((g) => (
                        <GenreChip key={g.id} small pressed={picked?.id === g.id} onClick={() => pickGenre(picked?.id === g.id ? shelf.id : g.id)}>
                          {g.name}
                        </GenreChip>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Three of the newest books, standing face out on a small shelf of their own. */}
          <CoverDisplay books={newest.slice(0, 3)} />
        </div>
      </div>

      {browsing && newest.length > 3 && <NewOnTheShelves books={newest} />}

      <div ref={listTop} className={cn("scroll-mt-24", browsing && newest.length > 3 ? "mt-14 sm:mt-16" : "mt-8 sm:mt-10")}>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            {browsing && (
              <h2 className="mb-1 font-heading text-2xl font-semibold tracking-[-0.015em] text-ink sm:text-[1.75rem]">Every book</h2>
            )}
            <p className={cn("min-w-0 text-[0.9375rem]", browsing ? "text-muted" : "text-muted")} aria-live="polite">
              <span className={cn("tnum", browsing ? "text-muted" : "font-semibold text-ink")}>{count}</span>
              {result.data && urlTerm && (
                <>
                  {" "}
                  for <span className="text-ink wrap-anywhere">&ldquo;{urlTerm}&rdquo;</span>
                </>
              )}
            </p>
          </div>
          <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
            <Button variant="secondary" className="shrink-0 sm:hidden" onClick={() => setFiltersOpen(true)}>
              <SlidersHorizontal className="size-4" /> Filters
              {filterCount}
            </Button>
            <Button
              variant="secondary"
              className={cn("hidden shrink-0 sm:inline-flex", panelOpen && "bg-sunk")}
              aria-expanded={panelOpen}
              aria-controls="catalogue-filters"
              onClick={() => setPanelOpen((o) => !o)}
            >
              <SlidersHorizontal className="size-4" /> Filters
              {filterCount}
            </Button>
            {memberSort}
            <ViewSwitch
              className="hidden sm:inline-flex"
              value={view}
              options={[
                { value: "grid", label: "Cover grid", icon: LayoutGrid },
                { value: "list", label: "List", icon: List },
              ]}
              onChange={(v) => update({ view: v === "grid" ? null : v }, false)}
            />
          </div>
        </div>

        <AnimatePresence initial={false}>
          {panelOpen && (
            <motion.div
              key="filters"
              id="catalogue-filters"
              className="hidden overflow-hidden sm:block"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            >
              <div className="pt-4">
                <div className="rounded-xl border border-rule bg-surface p-5 shadow-card sm:p-6">
                  <MemberFilters
                    key={panelKey}
                    layout="wide"
                    filters={filters}
                    onApply={(f) => {
                      applyFilters(f);
                      setPanelOpen(false);
                    }}
                  />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {detailChips.length > 0 && <FilterPills chips={detailChips} onRemove={(k) => update({ [k]: null })} onClear={showEverything} />}

        <div className={cn("mt-7 transition-opacity duration-300", result.isPlaceholderData && "opacity-60")}>
          {memberResults}
          {paging}
        </div>
      </div>

      <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
        <DialogContent title="Filters">
          <MemberFilters key={panelKey} layout="sheet" filters={filters} onApply={applyFilters} />
        </DialogContent>
      </Dialog>
    </>
  );
}

/** The number of books found, then one removable pill per filter. */
function ChipRow({
  count,
  chips,
  onRemove,
  onClear,
}: {
  count: string;
  chips: Array<{ key: FilterKey; label: string }>;
  onRemove: (key: FilterKey) => void;
  onClear: () => void;
}) {
  const calm = useCalm();
  const chip = (c: { key: FilterKey; label: string }) => ({
    type: "button" as const,
    onClick: () => onRemove(c.key),
    // 40px pills on touch, plus a 2px ::after margin so the tap area reaches 44px
    // without overlapping the next row (rows are 8px apart).
    className:
      "relative inline-flex min-h-7 min-w-0 max-w-full items-center gap-1.5 rounded-full border border-rule-strong bg-surface py-0.5 pl-2.5 pr-1.5 text-xs font-medium text-ink-soft transition-colors hover:border-muted hover:text-ink pointer-coarse:min-h-10 pointer-coarse:pl-3.5 pointer-coarse:pr-3 pointer-coarse:text-sm pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-0.5",
    "aria-label": `Remove filter: ${c.label}`,
  });
  const body = (c: { key: FilterKey; label: string }) => (
    <>
      <span className="truncate">{c.label}</span>
      <X className="size-3 shrink-0 text-muted pointer-coarse:size-3.5" aria-hidden="true" />
    </>
  );
  return (
    <div className="flex min-h-7 flex-wrap items-center gap-2" aria-live="polite">
      <p className="mr-2 text-sm text-muted tnum">{count}</p>
      {calm ? (
        chips.map((c) => (
          <button key={c.key} {...chip(c)}>
            {body(c)}
          </button>
        ))
      ) : (
        <AnimatePresence initial={false}>
          {chips.map((c) => (
            <motion.button key={c.key} layout initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} {...chip(c)}>
              {body(c)}
            </motion.button>
          ))}
        </AnimatePresence>
      )}
      {chips.length > 1 && (
        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center text-xs font-medium text-accent underline-offset-4 hover:underline pointer-coarse:min-h-11 pointer-coarse:px-2 pointer-coarse:text-sm"
        >
          Clear all
        </button>
      )}
    </div>
  );
}

/** Two or three icon buttons joined into one control. */
function ViewSwitch<V extends View>({
  value,
  options,
  onChange,
  className,
}: {
  value: View;
  options: Array<{ value: V; label: string; icon: React.ComponentType<{ className?: string }> }>;
  onChange: (v: V) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label="Layout" className={cn("inline-flex shrink-0 rounded-md border border-rule-strong bg-surface p-0.5 shadow-card", className)}>
      {options.map(({ value: v, label, icon: Icon }) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          aria-pressed={value === v}
          aria-label={label}
          title={label}
          className={cn(
            "inline-flex h-8 w-8 items-center justify-center rounded-[5px] transition-colors pointer-coarse:h-10 pointer-coarse:w-10",
            value === v ? "bg-sunk text-ink" : "text-muted hover:text-ink",
          )}
        >
          <Icon className="size-4" />
        </button>
      ))}
    </div>
  );
}

function FilterPanel({
  filters,
  genreOptions,
  onApply,
  stickySubmit,
}: {
  filters: Filters;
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
      className="space-y-4"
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
              {"\u2002".repeat(g.depth * 2)}
              {g.name}
              {!g.active ? " (inactive)" : ""}
            </option>
          ))}
        </Select>
      </Field>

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
        <legend className="mb-1.5 text-[0.8125rem] font-medium text-ink-soft">Price</legend>
        <div className="grid grid-cols-2 gap-2">
          <Input aria-label="Minimum price" type="number" min={0} step="0.01" placeholder="Min" value={draft.minPrice ?? ""} onChange={(e) => set("minPrice", e.target.value)} />
          <Input aria-label="Maximum price" type="number" min={0} step="0.01" placeholder="Max" value={draft.maxPrice ?? ""} onChange={(e) => set("maxPrice", e.target.value)} />
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1.5 text-[0.8125rem] font-medium text-ink-soft">Pages</legend>
        <div className="grid grid-cols-2 gap-2">
          <Input aria-label="Minimum pages" type="number" min={1} placeholder="Min" value={draft.minPages ?? ""} onChange={(e) => set("minPages", e.target.value)} />
          <Input aria-label="Maximum pages" type="number" min={1} placeholder="Max" value={draft.maxPages ?? ""} onChange={(e) => set("maxPages", e.target.value)} />
        </div>
      </fieldset>

      {/* Visible From/To labels: empty date inputs show no placeholder on iOS, so the two would look identical. */}
      <fieldset className="space-y-2">
        <legend className="mb-1.5 text-[0.8125rem] font-medium text-ink-soft">Published</legend>
        <label className="flex items-center gap-3">
          <span className="w-9 shrink-0 text-xs text-muted">From</span>
          <Input aria-label="Published on or after" type="date" value={draft.publishedAfter ?? ""} onChange={(e) => set("publishedAfter", e.target.value)} />
        </label>
        <label className="flex items-center gap-3">
          <span className="w-9 shrink-0 text-xs text-muted">To</span>
          <Input aria-label="Published on or before" type="date" value={draft.publishedBefore ?? ""} onChange={(e) => set("publishedBefore", e.target.value)} />
        </label>
      </fieldset>

      <div className={cn("pt-1", stickySubmit && "sticky -bottom-5 -mx-5 -mb-5 border-t border-rule bg-surface px-5 pb-5 pt-4 sm:-mx-6 sm:px-6")}>
        <Button type="submit" variant={stickySubmit ? "primary" : "secondary"} className="w-full">
          Apply filters
        </Button>
      </div>
    </form>
  );
}

/* ---------------- Members ---------------- */

/** A genre to browse: one tap narrows the shelves to it. */
function GenreChip({ pressed, onClick, small, children }: { pressed: boolean; onClick: () => void; small?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "inline-flex shrink-0 items-center whitespace-nowrap rounded-full border font-medium transition-colors",
        small ? "h-8 px-3 text-[0.8125rem] pointer-coarse:h-10 pointer-coarse:px-3.5" : "h-9 px-4 text-sm pointer-coarse:h-11",
        pressed
          ? small
            ? "border-accent/40 bg-accent-soft text-accent"
            : "border-accent bg-accent text-on-accent"
          : "border-rule-strong bg-surface text-ink-soft hover:border-muted hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

/** Applied filters, each one a pill that takes itself off. */
function FilterPills({
  chips,
  onRemove,
  onClear,
}: {
  chips: Array<{ key: FilterKey; label: string }>;
  onRemove: (key: FilterKey) => void;
  onClear: () => void;
}) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <AnimatePresence initial={false}>
        {chips.map((c) => (
          <motion.button
            key={c.key}
            layout
            type="button"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            onClick={() => onRemove(c.key)}
            aria-label={`Remove filter: ${c.label}`}
            className="relative inline-flex min-h-8 min-w-0 max-w-full items-center gap-1.5 rounded-full border border-accent/30 bg-accent-soft py-1 pl-3 pr-2 text-[0.8125rem] font-medium text-accent transition-colors hover:border-accent/60 pointer-coarse:min-h-10 pointer-coarse:pl-3.5 pointer-coarse:pr-3 pointer-coarse:text-sm pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-0.5"
          >
            <span className="truncate">{c.label}</span>
            <X className="size-3.5 shrink-0" aria-hidden="true" />
          </motion.button>
        ))}
      </AnimatePresence>
      {chips.length > 1 && (
        <button
          type="button"
          onClick={onClear}
          className="inline-flex min-h-8 items-center px-1 text-[0.8125rem] font-medium text-accent underline-offset-4 hover:underline pointer-coarse:min-h-11 pointer-coarse:px-2 pointer-coarse:text-sm"
        >
          Clear all
        </button>
      )}
    </div>
  );
}

/** Nothing to show, said plainly, with the way out. */
function NoBooks({ title, description, actions }: { title: string; description: string; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-rule-strong px-6 py-14 text-center sm:py-20">
      <svg width="64" height="40" viewBox="0 0 96 60" fill="none" aria-hidden="true" className="text-rule-strong">
        <rect x="18" y="16" width="11" height="38" rx="1.5" fill="currentColor" opacity="0.75" />
        <rect x="31" y="22" width="9" height="32" rx="1.5" fill="currentColor" opacity="0.5" />
        <rect x="47" y="12" width="11" height="42" rx="1.5" transform="rotate(16 47 12)" fill="currentColor" opacity="0.6" />
        <path d="M6 55h84" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      <h2 className="mt-5 max-w-xl font-heading text-xl font-semibold leading-snug text-ink text-balance wrap-anywhere sm:text-2xl">{title}</h2>
      <p className="mt-2 max-w-md text-[0.9375rem] leading-6 text-muted">{description}</p>
      {actions && <div className="mt-7 flex flex-wrap justify-center gap-2.5">{actions}</div>}
    </div>
  );
}

/**
 * The detailed filters. "wide" sits open under the toolbar on tablets and desktops; "sheet" fills the
 * phone's bottom sheet, with "Apply filters" kept in view while the form scrolls.
 */
function MemberFilters({ filters, onApply, layout }: { filters: Filters; onApply: (f: Filters) => void; layout: "wide" | "sheet" }) {
  const [draft, setDraft] = useState<Filters>(filters);
  const set = (k: FilterKey, v: string) => setDraft((d) => ({ ...d, [k]: v }));
  const wide = layout === "wide";
  const DETAIL: FilterKey[] = ["language", "author", "publisher", "minPrice", "maxPrice", "minPages", "maxPages", "publishedAfter", "publishedBefore"];
  const anyApplied = DETAIL.some((k) => filters[k]);
  const legend = "mb-1.5 text-[0.8125rem] font-medium text-ink-soft";

  return (
    <form
      className={wide ? "grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3" : "space-y-4"}
      onSubmit={(e) => {
        e.preventDefault();
        onApply(draft);
      }}
    >
      <Field label="Author">
        <Input value={draft.author ?? ""} onChange={(e) => set("author", e.target.value)} />
      </Field>
      <Field label="Publisher">
        <Input value={draft.publisher ?? ""} onChange={(e) => set("publisher", e.target.value)} />
      </Field>
      <Field label="Language" hint="The whole word, e.g. English">
        <Input value={draft.language ?? ""} onChange={(e) => set("language", e.target.value)} />
      </Field>

      <fieldset>
        <legend className={legend}>Price</legend>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
          <Input aria-label="Minimum price" type="number" min={0} step="0.01" placeholder="Min" value={draft.minPrice ?? ""} onChange={(e) => set("minPrice", e.target.value)} />
          <span className="text-sm text-muted" aria-hidden="true">to</span>
          <Input aria-label="Maximum price" type="number" min={0} step="0.01" placeholder="Max" value={draft.maxPrice ?? ""} onChange={(e) => set("maxPrice", e.target.value)} />
        </div>
      </fieldset>

      <fieldset>
        <legend className={legend}>Pages</legend>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
          <Input aria-label="Minimum pages" type="number" min={1} placeholder="Min" value={draft.minPages ?? ""} onChange={(e) => set("minPages", e.target.value)} />
          <span className="text-sm text-muted" aria-hidden="true">to</span>
          <Input aria-label="Maximum pages" type="number" min={1} placeholder="Max" value={draft.maxPages ?? ""} onChange={(e) => set("maxPages", e.target.value)} />
        </div>
      </fieldset>

      {/* Visible From/To labels: empty date inputs show no placeholder on iOS, so the two would look identical. */}
      <fieldset className="space-y-2">
        <legend className={legend}>Published</legend>
        <label className="flex items-center gap-3">
          <span className="w-9 shrink-0 text-xs text-muted">From</span>
          <Input aria-label="Published on or after" type="date" value={draft.publishedAfter ?? ""} onChange={(e) => set("publishedAfter", e.target.value)} />
        </label>
        <label className="flex items-center gap-3">
          <span className="w-9 shrink-0 text-xs text-muted">To</span>
          <Input aria-label="Published on or before" type="date" value={draft.publishedBefore ?? ""} onChange={(e) => set("publishedBefore", e.target.value)} />
        </label>
      </fieldset>

      <div
        className={cn(
          "flex items-center justify-end gap-2",
          wide ? "border-t border-rule pt-5 sm:col-span-2 lg:col-span-3" : "sticky -bottom-5 -mx-5 -mb-5 border-t border-rule bg-surface px-5 pb-5 pt-4 sm:-mx-6 sm:px-6",
        )}
      >
        {anyApplied && (
          <Button variant="ghost" className={wide ? undefined : "flex-1"} onClick={() => onApply({ genreId: filters.genreId })}>
            Reset
          </Button>
        )}
        <Button type="submit" className={wide ? "min-w-36" : "flex-1"}>
          Apply filters
        </Button>
      </div>
    </form>
  );
}

/** The ledge books stand on: a lit top edge and a soft shadow below. */
const LEDGE =
  "h-2.5 rounded-[2px] bg-[color-mix(in_oklab,var(--ink)_16%,var(--surface))] shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_12px_16px_-10px_rgba(21,32,27,0.5)] dark:bg-[color-mix(in_oklab,var(--ink)_20%,var(--surface))] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_12px_16px_-10px_rgba(0,0,0,0.9)]";

/** Three covers standing face out in the search band, the middle one forward. Wide screens only. */
function CoverDisplay({ books }: { books: BookResponse[] }) {
  if (books.length < 3) return <div className="hidden lg:block" />;
  const [left, middle, right] = books;
  const cover = (b: BookResponse, className: string, priority?: boolean) => (
    <Link href={`/books/${b.id}`} className={cn("group absolute bottom-2.5 block rounded-[4px] focus-visible:outline-offset-4", className)}>
      <CoverSource bookId={b.id}>
        <BookCover title={b.title} author={b.author} genre={b.genreName} seed={`${b.title}|${b.isbn}`} coverImageUrl={b.coverImageUrl} interactive priority={priority} />
      </CoverSource>
    </Link>
  );
  return (
    <div className="relative hidden h-[17.5rem] animate-rise [animation-delay:120ms] lg:block xl:h-[20rem]" role="group" aria-label="Newest books">
      {cover(left, "left-[4%] w-[37%] -rotate-[4deg] origin-bottom-right")}
      {cover(right, "right-[4%] w-[37%] rotate-[4deg] origin-bottom-left")}
      {cover(middle, "left-1/2 z-10 w-[44%] -translate-x-1/2 drop-shadow-[0_18px_22px_rgba(11,20,16,0.28)]", true)}
      <div aria-hidden="true" className={cn(LEDGE, "absolute inset-x-0 bottom-0")} />
    </div>
  );
}

/** The newest books, face out along one shelf. Scrolls sideways where they don't all fit. */
function NewOnTheShelves({ books }: { books: BookResponse[] }) {
  return (
    <section aria-labelledby="newest-heading" className="mt-12 sm:mt-14">
      <h2 id="newest-heading" className="font-heading text-2xl font-semibold tracking-[-0.015em] text-ink sm:text-[1.75rem]">
        New on the shelves
      </h2>
      <div className="scroll-strip -mx-4 mt-6 overflow-x-auto px-4 pb-3 [--cw:8.25rem] sm:mx-0 sm:px-0 sm:[--cw:9rem] lg:[--cw:9.5rem] xl:[--cw:10rem]">
        <ul
          className={cn(
            "relative flex w-max min-w-full gap-5 px-3 pt-2 sm:gap-7 sm:px-4",
            // The ledge, drawn under the row of covers (classes spelled out: Tailwind only sees whole class names).
            "before:absolute before:inset-x-0 before:top-[calc(0.5rem+var(--cw)*1.5)] before:h-2.5 before:rounded-[2px] before:bg-[color-mix(in_oklab,var(--ink)_16%,var(--surface))] before:shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_12px_16px_-10px_rgba(21,32,27,0.5)] dark:before:bg-[color-mix(in_oklab,var(--ink)_20%,var(--surface))] dark:before:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_12px_16px_-10px_rgba(0,0,0,0.9)]",
          )}
        >
          {books.map((b, i) => (
            <li key={b.id} className="w-(--cw) shrink-0 animate-cover-in" style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}>
              <Link href={`/books/${b.id}`} className="group block rounded-[4px] focus-visible:outline-offset-4">
                <CoverSource bookId={b.id}>
                  <BookCover title={b.title} author={b.author} genre={b.genreName} seed={`${b.title}|${b.isbn}`} coverImageUrl={b.coverImageUrl} interactive />
                </CoverSource>
                <div className="mt-6">
                  <p className="font-heading text-[0.9375rem] font-semibold leading-snug text-ink line-clamp-2 wrap-break-word transition-colors group-hover:text-accent">{b.title}</p>
                  <p className="mt-0.5 text-[0.8125rem] text-muted line-clamp-1">{b.author}</p>
                  <ShelfStatus book={b} className="mt-1.5 max-w-full text-[0.8125rem]" />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
