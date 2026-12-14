"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { BookPlus, FileUp, LayoutGrid, List, Pencil, SlidersHorizontal, Table2, X } from "lucide-react";
import { booksApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import type { BookResponse, BookSearchParams } from "@/lib/api/types";
import { queryKeys, useDebounced, useGenreOptions } from "@/lib/hooks";
import { useSession } from "@/lib/auth/use-session";
import { scrollToTopOf } from "@/lib/scroll";
import { cn, formatDate, formatNumber, formatPrice, formatYear } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { DataTable, SearchInput, Toolbar, TwoLine, type Column } from "@/components/ui/data-table";
import { EmptyState, PageHeader, Panel } from "@/components/ui/misc";
import { Pagination } from "@/components/ui/pagination";
import { FilterTabs } from "@/components/library/listing";
import { BookCard, BookGrid, BookGridSkeleton, BookList, BookRow, BookStatusBadge } from "@/components/book/book-bits";
import { BookCover } from "@/components/book/book-cover";
import { useCalm } from "@/components/shell/calm";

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
  const listTop = useRef<HTMLDivElement>(null);

  const page = Math.max(0, (num(params.get("page")) ?? 1) - 1);
  const sort = SORTS.some((s) => s.value === params.get("sort")) ? params.get("sort")! : "title,asc";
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
        {SORTS.map((s) => (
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

  /* ---------------- Members: covers to browse ---------------- */
  return (
    <>
      <PageHeader title="Catalogue" description="Search across titles, authors, ISBNs and publishers." />

      {/* The filter column needs room: below xl it moves into a dialog. */}
      <div className="grid gap-8 xl:grid-cols-[15rem_minmax(0,1fr)] xl:gap-10">
        <aside className="hidden xl:block" aria-label="Filters">
          <div className="sticky top-[calc(var(--header)+1.5rem)]">
            <Panel>
              <div className="border-b border-rule px-4 py-3">
                <h2 className="text-[0.9375rem] font-semibold text-ink">Filters</h2>
              </div>
              <div className="p-4">
                <FilterPanel key={panelKey} {...panelProps} />
              </div>
            </Panel>
          </div>
        </aside>

        <div ref={listTop} className="min-w-0 scroll-mt-20">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">{search("w-full sm:max-w-md")}</div>
            <div className="flex min-w-0 items-center gap-2">
              {filtersButton("xl:hidden")}
              {sortSelect}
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

          <div className="mt-4">{chipRow}</div>

          <div className={cn("mt-6 transition-opacity duration-300", result.isPlaceholderData && "opacity-60")}>
            {grid}
            {paging}
          </div>
        </div>
      </div>

      {dialog}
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
