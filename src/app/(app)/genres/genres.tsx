"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQueries, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { toast } from "sonner";
import { ArchiveRestore, ArchiveX, ChevronRight, FolderPlus, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { booksApi, genresApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import type { BookResponse, BookSearchParams, GenreResponse, PageResponse } from "@/lib/api/types";
import { buildGenreTree, flattenTree, queryKeys, useDebounced, useGenres, type GenreNode } from "@/lib/hooks";
import { useSession } from "@/lib/auth/use-session";
import { hashString } from "@/lib/cover";
import { cn, plural } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { SearchInput, Table, TwoLine, type Column } from "@/components/ui/data-table";
import { Badge, EmptyState, PageHeader, Panel } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/spinner";
import { BookSpine } from "@/components/book/book-spine";
import { BookCover } from "@/components/book/book-cover";
import dynamic from "next/dynamic";
import type { GenreDialogState } from "./genre-dialog";

// Keeps react-hook-form + zod out of the /genres first load; the dialog loads on first open.
const GenreDialog = dynamic(() => import("./genre-dialog").then((m) => m.GenreDialog));

export function Genres() {
  const { canManage } = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const genres = useGenres();
  const [dialog, setDialog] = useState<GenreDialogState>(null);
  const [confirm, setConfirm] = useState<{ kind: "deactivate" | "delete"; genre: GenreResponse } | null>(null);
  const [term, setTerm] = useState("");
  const debounced = useDebounced(term.trim(), 300);

  // Deep link from the overview: /genres?new=1
  useEffect(() => {
    if (params.get("new") === "1" && canManage) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDialog({ mode: "create" });
      router.replace("/genres", { scroll: false });
    }
  }, [params, canManage, router]);

  const tree = useMemo(() => buildGenreTree(genres.data ?? []), [genres.data]);
  const count = genres.data?.length ?? 0;
  const nameOf = useMemo(() => new Map((genres.data ?? []).map((g) => [g.id, g.name])), [genres.data]);

  // Top-level genres start open, deeper branches closed, until someone says otherwise.
  const [openState, setOpenState] = useState<Record<number, boolean>>({});
  const isOpen = (n: GenreNode) => openState[n.id] ?? n.depth === 0;
  const toggle = (n: GenreNode) => setOpenState((s) => ({ ...s, [n.id]: !isOpen(n) }));
  const branches = useMemo(() => flattenTree(tree).filter((n) => n.children.length > 0), [tree]);
  const setAll = (open: boolean) => setOpenState(Object.fromEntries(branches.map((n) => [n.id, open])));

  const search = useQuery({
    queryKey: queryKeys.genreSearch(debounced),
    queryFn: () => genresApi.search(debounced, { page: 0, size: 50, sort: "name,asc" }),
    enabled: debounced.length >= 1,
    select: (p) => (canManage ? p.content : p.content.filter((g) => g.active)),
  });

  const handlers: Handlers = {
    onEdit: (g) => setDialog({ mode: "edit", genre: g }),
    onAddChild: (g) => setDialog({ mode: "create", parentId: g.id }),
    onConfirm: (kind, genre) => setConfirm({ kind, genre }),
  };

  const searchBox = (
    <SearchInput
      id="genre-search"
      label="Search genres"
      placeholder={canManage ? "Search by name or code" : "Search genres"}
      value={term}
      onChange={(e) => setTerm(e.target.value)}
      className="w-full"
    />
  );

  const loadingOrEmpty = genres.isPending ? (
    <div role="status" aria-label="Loading genres" className="space-y-px">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex items-center gap-6 border-b border-rule px-4 py-3.5 last:border-b-0 sm:px-5">
          <Skeleton className="h-4 w-1/4" />
          <Skeleton className="h-4 w-1/6" />
          <Skeleton className="h-4 w-1/6" />
        </div>
      ))}
    </div>
  ) : genres.isError ? (
    <EmptyState
      className={canManage ? "m-4 border-0" : undefined}
      title="Couldn't load genres"
      description={errorMessage(genres.error)}
      action={<Button variant="secondary" onClick={() => genres.refetch()}>Try again</Button>}
    />
  ) : count === 0 ? (
    <EmptyState
      className={canManage ? "m-4 border-0" : undefined}
      title="No genres yet"
      description={canManage ? "Create a genre before adding books. Every book belongs to one." : "Genres will appear once staff create them."}
      action={canManage ? <Button onClick={() => setDialog({ mode: "create" })}>Create the first genre</Button> : undefined}
    />
  ) : null;

  return (
    <>
      <PageHeader
        title="Genres"
        description={canManage ? "Arrange how the catalogue is grouped. Display order controls the sequence members see." : "Walk the shelves by subject. Pick a book off one, or open a genre in the catalogue."}
        actions={
          canManage ? (
            <Button onClick={() => setDialog({ mode: "create" })}>
              <FolderPlus className="size-4" /> New genre
            </Button>
          ) : (
            <div className="w-full sm:w-72">{searchBox}</div>
          )
        }
      />

      {canManage ? (
        <Panel className="overflow-hidden">
          {/* The search box keeps its place whatever shows below it, so typing never loses focus. */}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-rule px-4 py-3 sm:px-5">
            <div className="w-full sm:w-80">{searchBox}</div>
            {!debounced && !loadingOrEmpty && (
              <div className="flex items-center gap-2">
                <p className="mr-1 text-sm text-muted tnum">{plural(count, "genre")}</p>
                {branches.length > 0 && (
                  <>
                    <Button variant="ghost" size="xs" onClick={() => setAll(true)}>
                      Expand all
                    </Button>
                    <Button variant="ghost" size="xs" onClick={() => setAll(false)}>
                      Collapse all
                    </Button>
                  </>
                )}
              </div>
            )}
          </div>
          {debounced ? (
            <StaffSearchResults query={search} term={debounced} nameOf={nameOf} handlers={handlers} />
          ) : (
            (loadingOrEmpty ?? <GenreTable tree={tree} nameOf={nameOf} handlers={handlers} isOpen={isOpen} onToggle={toggle} />)
          )}
        </Panel>
      ) : (
        <>
          {debounced ? (
            <MemberSearchResults query={search} term={debounced} nameOf={nameOf} />
          ) : genres.isPending ? (
            <GenreDirectorySkeleton />
          ) : (
            (loadingOrEmpty ?? <GenreDirectory tree={tree} />)
          )}
        </>
      )}

      {canManage && (
        <>
          <GenreDialog state={dialog} onClose={() => setDialog(null)} allGenres={genres.data ?? []} />
          <GenreConfirm confirm={confirm} onClose={() => setConfirm(null)} tree={tree} />
        </>
      )}
    </>
  );
}

interface Handlers {
  onEdit: (g: GenreResponse) => void;
  onAddChild: (g: GenreResponse) => void;
  onConfirm: (kind: "deactivate" | "delete", g: GenreResponse) => void;
}

const nameLink = "underline-offset-2 transition-colors hover:text-accent hover:underline pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center";

function statusBadge(g: GenreResponse) {
  return g.active ? <Badge tone="ok">Active</Badge> : <Badge>Inactive</Badge>;
}

/* ---------------- Staff: the tree as table rows ---------------- */

function GenreTable({
  tree,
  nameOf,
  handlers,
  isOpen,
  onToggle,
}: {
  tree: GenreNode[];
  nameOf: Map<number, string>;
  handlers: Handlers;
  isOpen: (n: GenreNode) => boolean;
  onToggle: (n: GenreNode) => void;
}) {
  const visible: GenreNode[] = [];
  const walk = (list: GenreNode[]) => {
    for (const n of list) {
      visible.push(n);
      if (n.children.length > 0 && isOpen(n)) walk(n.children);
    }
  };
  walk(tree);

  const columns: Column<GenreNode>[] = [
    {
      key: "name",
      header: "Name",
      cell: (n) => {
        const hasChildren = n.children.length > 0;
        const open = isOpen(n);
        return (
          // 20px a level on phones, 24px from sm, so deep branches keep room for their names.
          <div className="flex min-w-0 items-center gap-1.5 pl-[calc(var(--depth)*1.25rem)] sm:pl-[calc(var(--depth)*1.5rem)]" style={{ "--depth": n.depth } as React.CSSProperties}>
            {hasChildren ? (
              <button
                type="button"
                onClick={() => onToggle(n)}
                aria-expanded={open}
                aria-label={open ? `Collapse ${n.name}` : `Expand ${n.name}`}
                className="relative inline-flex size-6 shrink-0 items-center justify-center rounded text-muted transition-colors hover:bg-rule/70 hover:text-ink pointer-coarse:after:absolute pointer-coarse:after:-inset-2.5"
              >
                <ChevronRight className={cn("size-4", open && "rotate-90")} />
              </button>
            ) : (
              <span className="size-6 shrink-0" aria-hidden="true" />
            )}
            <TwoLine
              className={cn("max-w-[24rem]", !n.active && "opacity-60")}
              primary={
                <Link href={`/books?genreId=${n.id}`} className={nameLink}>
                  {n.name}
                </Link>
              }
              secondary={n.description || undefined}
            />
          </div>
        );
      },
    },
    { key: "code", header: "Code", cell: (n) => <span className="font-mono text-[0.8125rem] text-muted">{n.code}</span> },
    {
      key: "parent",
      header: "Parent",
      className: "whitespace-nowrap",
      cell: (n) => (n.parentGenreId != null && nameOf.get(n.parentGenreId)) || <span className="text-muted">—</span>,
    },
    { key: "children", header: "Sub-genres", align: "right", className: "w-28", cell: (n) => (n.children.length > 0 ? n.children.length : <span className="text-muted">0</span>) },
    { key: "order", header: <span title="Display order">Order</span>, align: "right", className: "w-20", cell: (n) => n.displayOrder },
    { key: "status", header: "Status", className: "w-28", cell: statusBadge },
  ];

  return <Table rows={visible} columns={columns} caption="Genre tree" minWidth="min-w-[820px]" actions={(n) => <GenreActions genre={n} {...handlers} />} />;
}

function StaffSearchResults({
  query,
  term,
  nameOf,
  handlers,
}: {
  query: UseQueryResult<GenreResponse[]>;
  term: string;
  nameOf: Map<number, string>;
  handlers: Handlers;
}) {
  if (query.isPending) return <Skeleton className="m-4 h-32 sm:m-5" />;
  if (query.isError) return <p className="px-4 py-6 text-sm text-danger sm:px-5">{errorMessage(query.error)}</p>;
  if (!query.data?.length) return <EmptyState className="m-4 border-0" title={`No genres match "${term}"`} description="Try part of the name or code." />;
  const columns: Column<GenreResponse>[] = [
    {
      key: "name",
      header: "Name",
      cell: (g) => (
        <TwoLine
          className="max-w-[24rem]"
          primary={
            <Link href={`/books?genreId=${g.id}`} className={nameLink}>
              {g.name}
            </Link>
          }
          secondary={g.description || undefined}
        />
      ),
    },
    { key: "code", header: "Code", cell: (g) => <span className="font-mono text-[0.8125rem] text-muted">{g.code}</span> },
    { key: "parent", header: "Parent", className: "whitespace-nowrap", cell: (g) => (g.parentGenreId != null && nameOf.get(g.parentGenreId)) || <span className="text-muted">—</span> },
    { key: "order", header: <span title="Display order">Order</span>, align: "right", className: "w-20", cell: (g) => g.displayOrder },
    { key: "status", header: "Status", className: "w-28", cell: statusBadge },
  ];
  return <Table rows={query.data} columns={columns} caption={`Genres matching ${term}`} minWidth="min-w-[720px]" actions={(g) => <GenreActions genre={g} {...handlers} />} />;
}

function GenreActions({ genre, onEdit, onAddChild, onConfirm }: Handlers & { genre: GenreResponse }) {
  const queryClient = useQueryClient();

  const restore = useMutation({
    mutationFn: () =>
      genresApi.update(genre.id, {
        code: genre.code,
        name: genre.name,
        description: genre.description,
        displayOrder: genre.displayOrder,
        active: true,
        parentGenreId: genre.parentGenreId,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.genres });
      void queryClient.invalidateQueries({ queryKey: queryKeys.stats });
      toast.success(`${genre.name} is active again`);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  return (
    <>
      <Button variant="ghost" size="xs" onClick={() => onEdit(genre)} aria-label={`Edit ${genre.name}`}>
        <Pencil className="size-3.5" /> Edit
      </Button>
      <Dropdown.Root>
        <Dropdown.Trigger
          className="inline-flex size-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-rule/70 hover:text-ink data-[state=open]:bg-rule/70 data-[state=open]:text-ink pointer-coarse:size-10"
          aria-label={`Actions for ${genre.name}`}
        >
          <MoreHorizontal className="size-4" />
        </Dropdown.Trigger>
        <Dropdown.Portal>
          <Dropdown.Content
            align="end"
            sideOffset={6}
            collisionPadding={12}
            className="z-50 min-w-52 max-w-[calc(100vw-1.5rem)] origin-(--radix-dropdown-menu-content-transform-origin) rounded-lg border border-rule bg-surface p-1 shadow-pop data-[state=open]:animate-menu-in data-[state=closed]:animate-menu-out"
          >
            <MenuItem icon={Pencil} onSelect={() => onEdit(genre)}>Edit</MenuItem>
            <MenuItem icon={Plus} onSelect={() => onAddChild(genre)}>Add sub-genre</MenuItem>
            {genre.active ? (
              <MenuItem icon={ArchiveX} onSelect={() => onConfirm("deactivate", genre)}>Deactivate</MenuItem>
            ) : (
              <MenuItem icon={ArchiveRestore} onSelect={() => restore.mutate()}>Reactivate</MenuItem>
            )}
            <Dropdown.Separator className="my-1 h-px bg-rule" />
            <MenuItem icon={Trash2} danger onSelect={() => onConfirm("delete", genre)}>Delete permanently</MenuItem>
          </Dropdown.Content>
        </Dropdown.Portal>
      </Dropdown.Root>
    </>
  );
}

/* ---------------- Members: a bookcase for each subject ---------------- */

type ShelfQuery = UseQueryResult<PageResponse<BookResponse>>;

/** The query the catalogue runs for a genre, so opening one from here shows its books from the cache. */
const shelfParams = (genreId: number): BookSearchParams => ({ genreId, active: true, page: 0, size: 20, sort: "title,asc" });

/** Spines per section before "more": a shelf, not a list. Phones hold fewer (see ShelfGroup). */
const SPINES = 11;

/** A spine's height and thickness, fixed for each book so a shelf looks the same on every visit. */
function spineSize(seed: string) {
  const h = hashString(seed);
  const height = 154 + (h % 6) * 8;
  const width = 28 + ((h >>> 5) % 5) * 4;
  // `--shelf` scales the whole shelf down on phones.
  return { height: `calc(${height}px * var(--shelf))`, width: `calc(${width}px * var(--shelf))` };
}

function GenreDirectory({ tree }: { tree: GenreNode[] }) {
  const all = useMemo(() => flattenTree(tree), [tree]);
  const shelves = useQueries({
    queries: all.map((g) => {
      const params = shelfParams(g.id);
      return { queryKey: queryKeys.bookSearch(params), queryFn: ({ signal }: { signal: AbortSignal }) => booksApi.search(params, signal) };
    }),
  });
  const shelfOf = new Map(all.map((g, i) => [g.id, shelves[i]]));

  return (
    // A wrapping row rather than a grid: bookcases sit two or three abreast, a big genre takes the full width,
    // and a case left alone on the last row widens to fill it.
    <ul className="flex flex-wrap gap-5 [--shelf:0.82] sm:[--shelf:0.9] lg:gap-6 lg:[--shelf:1]" aria-label="Genres">
      {tree.map((node, i) => (
        <Bookcase key={node.id} node={node} shelfOf={shelfOf} index={i} />
      ))}
    </ul>
  );
}

function GenreDirectorySkeleton() {
  return (
    <div className="flex flex-wrap gap-5 lg:gap-6" role="status" aria-label="Loading genres">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className={cn("rounded-2xl border border-rule bg-surface p-5 shadow-card sm:p-6", i === 0 ? "flex-[1_1_100%]" : "flex-[1_1_20rem]")}>
          <Skeleton className="h-7 w-2/5 rounded-md" />
          <Skeleton className="mt-3 h-4 w-3/5 rounded" />
          <Skeleton className="mt-6 h-52 w-full rounded-xl" />
        </div>
      ))}
    </div>
  );
}

/**
 * One subject as a small bookcase: its name, what it holds, and a shelf of its books. The first book of
 * each section faces out, cover forward, the way a library shows off a shelf; the rest stand spine out.
 */
function Bookcase({ node, shelfOf, index }: { node: GenreNode; shelfOf: Map<number, ShelfQuery>; index: number }) {
  const groups = [node, ...flattenTree(node.children)];
  const counts = groups.map((g) => shelfOf.get(g.id)?.data?.totalElements);
  const total = counts.every((c) => c !== undefined) ? counts.reduce<number>((a, c) => a + (c ?? 0), 0) : undefined;
  // A genre whose books all sit in its sections has nothing of its own to stand on the shelf.
  const shown = groups.filter((g, i) => counts[i] !== 0 || (g === node && total === 0));
  const wide = (total ?? 0) > 8;

  return (
    <li
      className={cn("flex min-w-0 animate-rise flex-col rounded-2xl border border-rule bg-surface shadow-card", wide ? "flex-[1_1_100%]" : "flex-[1_1_20rem]")}
      style={{ animationDelay: `${Math.min(index, 6) * 70}ms` }}
    >
      <section aria-labelledby={`case-${node.id}`} className="flex flex-1 flex-col">
        <header className="flex items-start justify-between gap-4 px-5 pt-5 sm:px-6 sm:pt-6">
          <div className="min-w-0">
            <h2 id={`case-${node.id}`} className="font-heading text-2xl font-semibold leading-tight tracking-[-0.015em] text-ink wrap-break-word">
              <Link href={`/books?genreId=${node.id}`} className="tap transition-colors hover:text-accent">
                {node.name}
              </Link>
            </h2>
            {node.description && <p className="mt-1.5 text-sm leading-6 text-muted">{node.description}</p>}
          </div>
          <p className="shrink-0 pt-1.5 text-sm text-muted tnum">{total === undefined ? "\u00a0" : total === 0 ? "Empty" : plural(total, "book")}</p>
        </header>

        {/* The back of the bookcase: a recess the books stand in, lit from the front. */}
        <div className="m-2 mt-5 flex flex-1 flex-col justify-end overflow-x-auto rounded-xl bg-sunk px-3 pb-3 pt-6 shadow-[inset_0_12px_18px_-14px_rgba(21,32,27,0.35)] scroll-strip sm:m-3 sm:mt-5 sm:px-4 dark:shadow-[inset_0_12px_18px_-14px_rgba(0,0,0,0.9)]">
          <div className="flex min-w-full flex-wrap gap-y-5">
            {shown.map((g) => (
              <ShelfGroup key={g.id} genre={g} query={shelfOf.get(g.id)} />
            ))}
          </div>
        </div>
      </section>
    </li>
  );
}

const ledge =
  "h-2.5 bg-[color-mix(in_oklab,var(--ink)_16%,var(--surface))] shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_12px_16px_-10px_rgba(21,32,27,0.5)] dark:bg-[color-mix(in_oklab,var(--ink)_20%,var(--surface))] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_12px_16px_-10px_rgba(0,0,0,0.9)]";

/** One section's stretch of the shelf: a cover facing out, its spines, the ledge, and its label. */
function ShelfGroup({ genre, query }: { genre: GenreNode; query: ShelfQuery | undefined }) {
  const books = query?.data?.content ?? [];
  const total = query?.data?.totalElements ?? 0;
  const href = `/books?genreId=${genre.id}`;
  const [face, ...spines] = books.slice(0, SPINES + 1);
  const more = total - Math.min(books.length, SPINES + 1);

  return (
    // Grows to the end of its row, so the ledge runs the width of the bookcase.
    <div className="flex min-w-0 flex-[1_0_auto] flex-col">
      <div className={cn("flex items-end gap-[3px] pl-1 pr-5", query?.data && !face ? "h-20" : "h-[calc(184px*var(--shelf))]")}>
        {query?.isPending ? (
          <div className="flex items-end gap-[3px]" role="status" aria-label={`Loading ${genre.name}`}>
            <div className="skeleton aspect-[2/3] w-[calc(112px*var(--shelf))] rounded-[2px_4px_4px_2px]" />
            {[164, 180, 156, 172].map((h, i) => (
              <div key={i} className="skeleton w-[calc(34px*var(--shelf))] rounded-[2px]" style={{ height: `calc(${h}px * var(--shelf))` }} />
            ))}
          </div>
        ) : query?.isError ? (
          <p className="mb-4 max-w-60 text-sm text-danger">{errorMessage(query.error)}</p>
        ) : !face ? (
          <p className="mb-4 font-heading text-[0.9375rem] italic text-muted">No books on this shelf yet.</p>
        ) : (
          <ul className="flex items-end gap-[3px] max-sm:[&>li:nth-child(n+8)]:hidden" aria-label={`Books in ${genre.name}`}>
            <li className="mr-1.5">
              <Link href={`/books/${face.id}`} className="group block w-[calc(112px*var(--shelf))] rounded-[4px] focus-visible:outline-offset-2">
                <BookCover title={face.title} author={face.author} genre={face.genreName} seed={`${face.title}|${face.isbn}`} coverImageUrl={face.coverImageUrl} interactive />
              </Link>
            </li>
            {spines.map((b) => {
              const seed = `${b.title}|${b.isbn}`;
              return (
                <li key={b.id}>
                  <Link href={`/books/${b.id}`} aria-label={`${b.title} by ${b.author}`} title={b.title} className="group block rounded-[2px] focus-visible:outline-offset-2">
                    <BookSpine
                      title={b.title}
                      author={b.author}
                      seed={seed}
                      {...spineSize(seed)}
                      className="transition-[translate] duration-300 ease-settle group-hover:-translate-y-0.5 group-focus-visible:-translate-y-0.5"
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div aria-hidden="true" className={ledge} />
      <div className="flex items-baseline justify-between gap-3 pr-5 pt-2.5">
        <Link
          href={href}
          className="group/label inline-flex items-baseline gap-1.5 whitespace-nowrap text-sm font-medium text-ink-soft transition-colors hover:text-accent pointer-coarse:min-h-11 pointer-coarse:items-center"
        >
          <span className="underline-offset-4 group-hover/label:underline">{genre.name}</span>
          {query?.data && <span className="text-[0.8125rem] font-normal text-muted tnum">{total}</span>}
        </Link>
        {more > 0 && (
          <Link href={href} className="whitespace-nowrap text-[0.8125rem] font-medium text-accent hover:underline pointer-coarse:min-h-11 pointer-coarse:inline-flex pointer-coarse:items-center">
            {more} more
          </Link>
        )}
      </div>
    </div>
  );
}

function MemberSearchResults({ query, term, nameOf }: { query: UseQueryResult<GenreResponse[]>; term: string; nameOf: Map<number, string> }) {
  if (query.isPending) return <Skeleton className="h-40 rounded-xl" />;
  if (query.isError) return <p className="text-sm text-danger">{errorMessage(query.error)}</p>;
  if (!query.data?.length) return <EmptyState title={`No genres match \u201c${term}\u201d`} description="Try part of the name, such as “fic” for Fiction." />;
  return (
    <ul className="divide-y divide-rule overflow-hidden rounded-xl border border-rule bg-surface shadow-card" aria-label={`Genres matching ${term}`}>
      {query.data.map((g) => {
        const parent = g.parentGenreId != null ? nameOf.get(g.parentGenreId) : undefined;
        return (
          <li key={g.id}>
            <Link href={`/books?genreId=${g.id}`} className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-sunk/50 focus-visible:-outline-offset-2 sm:px-6">
              <span className="min-w-0 flex-1">
                <span className="block font-heading text-lg font-semibold leading-snug text-ink wrap-break-word transition-colors group-hover:text-accent">{g.name}</span>
                {parent && <span className="mt-0.5 block text-[0.8125rem] text-ink-soft">In {parent}</span>}
                {g.description && <span className="mt-0.5 block text-sm text-muted line-clamp-1">{g.description}</span>}
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function MenuItem({
  icon: Icon,
  children,
  onSelect,
  danger,
}: {
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
  onSelect: () => void;
  danger?: boolean;
}) {
  return (
    <Dropdown.Item
      onSelect={onSelect}
      className={cn(
        "flex h-9 cursor-pointer items-center gap-2.5 rounded-md px-3 text-sm outline-none pointer-coarse:h-11",
        danger ? "text-danger data-[highlighted]:bg-danger-soft" : "text-ink-soft data-[highlighted]:bg-sunk data-[highlighted]:text-ink",
      )}
    >
      <Icon className="size-4" /> {children}
    </Dropdown.Item>
  );
}

function GenreConfirm({
  confirm,
  onClose,
  tree,
}: {
  confirm: { kind: "deactivate" | "delete"; genre: GenreResponse } | null;
  onClose: () => void;
  tree: GenreNode[];
}) {
  const queryClient = useQueryClient();
  // Keep the last target after `confirm` clears so the dialog stays mounted and can animate out.
  const [last, setLast] = useState(confirm);
  if (confirm && confirm !== last) setLast(confirm);
  const shown = confirm ?? last;
  const node = shown ? flattenTree(tree).find((n) => n.id === shown.genre.id) : undefined;
  const descendants = node ? flattenTree(node.children).length : 0;

  const mutation = useMutation({
    mutationFn: () => (shown!.kind === "delete" ? genresApi.hardDelete(shown!.genre.id) : genresApi.deactivate(shown!.genre.id)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.genres });
      void queryClient.invalidateQueries({ queryKey: queryKeys.stats });
      toast.success(shown!.kind === "delete" ? `Deleted ${shown!.genre.name}` : `${shown!.genre.name} deactivated`);
      onClose();
    },
    onError: (err) => {
      const msg = errorMessage(err);
      toast.error(
        /constraint/i.test(msg) ? "This genre still has books. Move or delete those books first, or deactivate the genre instead." : msg,
      );
    },
  });

  if (!shown) return null;
  const g = shown.genre;

  return shown.kind === "deactivate" ? (
    <ConfirmDialog
      open={confirm !== null}
      onOpenChange={(o) => !o && onClose()}
      title={`Deactivate ${g.name}?`}
      description="Members won't see this genre. Its books stay in the catalogue, and you can reactivate it at any time."
      confirmLabel="Deactivate"
      tone="primary"
      loading={mutation.isPending}
      onConfirm={() => mutation.mutate()}
    />
  ) : (
    <ConfirmDialog
      open={confirm !== null}
      onOpenChange={(o) => !o && onClose()}
      title={`Delete ${g.name} permanently?`}
      description={
        <>
          {descendants > 0 && (
            <>
              Its <strong className="font-medium text-ink">{descendants} sub-genre{descendants === 1 ? "" : "s"}</strong> will be deleted
              too.{" "}
            </>
          )}
          This can&rsquo;t be undone. If any books use this genre, deletion will fail.
        </>
      }
      confirmText={g.code}
      confirmLabel="Delete permanently"
      loading={mutation.isPending}
      onConfirm={() => mutation.mutate()}
    />
  );
}
