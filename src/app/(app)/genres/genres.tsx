"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { toast } from "sonner";
import { ArchiveRestore, ArchiveX, ChevronRight, FolderPlus, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { genresApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import type { GenreResponse } from "@/lib/api/types";
import { buildGenreTree, flattenTree, queryKeys, useDebounced, useGenres, type GenreNode } from "@/lib/hooks";
import { useSession } from "@/lib/auth/use-session";
import { cn, plural } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { SearchInput, Table, TwoLine, type Column } from "@/components/ui/data-table";
import { Badge, EmptyState, PageHeader, Panel } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/spinner";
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
      placeholder="Search by name or code"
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
        description={canManage ? "Arrange how the catalogue is grouped. Display order controls the sequence members see." : "Browse the catalogue by subject."}
        actions={
          canManage ? (
            <Button onClick={() => setDialog({ mode: "create" })}>
              <FolderPlus className="size-4" /> New genre
            </Button>
          ) : undefined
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
          <div className="mb-6 sm:w-80">{searchBox}</div>
          {debounced ? <MemberSearchResults query={search} term={debounced} /> : (loadingOrEmpty ?? <GenreDirectory tree={tree} />)}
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

/* ---------------- Members: a directory of subjects ---------------- */

function GenreDirectory({ tree }: { tree: GenreNode[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Genre tree">
      {tree.map((node, i) => {
        const subs = flattenTree(node.children);
        return (
          <li key={node.id} className="animate-rise" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
            <Panel className="flex h-full flex-col p-4 sm:p-5">
              <h2 className="text-base font-semibold text-ink wrap-break-word">
                <Link href={`/books?genreId=${node.id}`} className="tap transition-colors hover:text-accent">
                  {node.name}
                </Link>
              </h2>
              {node.description && <p className="mt-1 text-sm leading-6 text-muted line-clamp-2">{node.description}</p>}
              {subs.length > 0 && (
                <ul className="mt-4 flex flex-wrap gap-1.5 border-t border-rule pt-4" aria-label={`Sub-genres of ${node.name}`}>
                  {subs.map((c) => (
                    <li key={c.id}>
                      <Link
                        href={`/books?genreId=${c.id}`}
                        className="relative inline-flex min-h-7 items-center rounded-full border border-rule-strong px-2.5 text-[0.8125rem] text-ink-soft transition-colors hover:border-accent hover:text-accent pointer-coarse:min-h-10 pointer-coarse:px-3.5 pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-0.5"
                      >
                        {c.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-auto pt-4">
                <Link href={`/books?genreId=${node.id}`} className="inline-flex items-center gap-1 text-[0.8125rem] font-medium text-accent hover:underline pointer-coarse:min-h-11">
                  Browse books <ChevronRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
            </Panel>
          </li>
        );
      })}
    </ul>
  );
}

function MemberSearchResults({ query, term }: { query: UseQueryResult<GenreResponse[]>; term: string }) {
  if (query.isPending) return <Skeleton className="h-40 rounded-lg" />;
  if (query.isError) return <p className="text-sm text-danger">{errorMessage(query.error)}</p>;
  if (!query.data?.length) return <EmptyState title={`No genres match "${term}"`} description="Try part of the name or code." />;
  return (
    <Panel className="overflow-hidden">
      <ul className="divide-y divide-rule">
        {query.data.map((g) => (
          <li key={g.id}>
            <Link href={`/books?genreId=${g.id}`} className="group flex items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-sunk/50 sm:px-5">
              <span className="min-w-0">
                <span className="block text-sm font-medium text-ink wrap-break-word group-hover:text-accent">{g.name}</span>
                {g.description && <span className="block truncate text-[0.8125rem] text-muted">{g.description}</span>}
              </span>
              <span className="shrink-0 font-mono text-xs text-muted">{g.code}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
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
