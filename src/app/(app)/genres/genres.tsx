"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { ArchiveRestore, ArchiveX, ChevronRight, FolderPlus, MoreHorizontal, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { genresApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import type { GenreResponse } from "@/lib/api/types";
import { buildGenreTree, flattenTree, queryKeys, useDebounced, useGenres, type GenreNode } from "@/lib/hooks";
import { useSession } from "@/lib/auth/use-session";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/field";
import { Badge, EmptyState, PageHeader } from "@/components/ui/misc";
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

  const search = useQuery({
    queryKey: queryKeys.genreSearch(debounced),
    queryFn: () => genresApi.search(debounced, { page: 0, size: 50, sort: "name,asc" }),
    enabled: debounced.length >= 1,
    select: (p) => (canManage ? p.content : p.content.filter((g) => g.active)),
  });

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

      <div className="relative mb-8 max-w-xl">
        <Search className="pointer-events-none absolute left-0 top-1/2 size-5 -translate-y-1/2 text-muted" strokeWidth={1.25} aria-hidden="true" />
        <label htmlFor="genre-search" className="sr-only">
          Search genres
        </label>
        <Input id="genre-search" type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search by name or code" className="h-14 rounded-none border-x-0 border-t-0 pl-9 pr-0 font-display text-2xl focus:ring-0 pointer-fine:text-2xl" />
      </div>

      {debounced ? (
        <SearchResults query={search} term={debounced} />
      ) : genres.isPending ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      ) : genres.isError ? (
        <EmptyState title="Couldn't load genres" description={errorMessage(genres.error)} action={<Button variant="secondary" onClick={() => genres.refetch()}>Try again</Button>} />
      ) : count === 0 ? (
        <EmptyState
          title="No genres yet"
          description={canManage ? "Create a genre before adding books. Every book belongs to one." : "Genres will appear once staff create them."}
          action={canManage ? <Button onClick={() => setDialog({ mode: "create" })}>Create the first genre</Button> : undefined}
        />
      ) : (
        <ul className="border-t border-rule" aria-label="Genre tree">
          {tree.map((node) => (
            <GenreRow
              key={node.id}
              node={node}
              canManage={canManage}
              onEdit={(g) => setDialog({ mode: "edit", genre: g })}
              onAddChild={(g) => setDialog({ mode: "create", parentId: g.id })}
              onConfirm={(kind, genre) => setConfirm({ kind, genre })}
            />
          ))}
        </ul>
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

function SearchResults({ query, term }: { query: UseQueryResult<GenreResponse[]>; term: string }) {
  if (query.isPending) return <Skeleton className="h-40" />;
  if (query.isError) return <p className="text-sm text-danger">{errorMessage(query.error)}</p>;
  if (!query.data?.length) return <EmptyState title={`No genres match "${term}"`} description="Try part of the name or code." />;
  return (
    <ul className="divide-y divide-rule border-y border-rule">
      {query.data.map((g) => (
        <li key={g.id}>
          <Link href={`/books?genreId=${g.id}`} className="flex items-center justify-between gap-4 py-4 hover:text-accent">
            <span className="min-w-0 wrap-break-word">
              <span className="font-display text-3xl leading-tight">{g.name}</span>
              <span className="ml-4 text-sm text-muted tnum">{g.code}</span>
            </span>
            {!g.active && <Badge>Inactive</Badge>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

interface RowProps {
  node: GenreNode;
  canManage: boolean;
  onEdit: (g: GenreResponse) => void;
  onAddChild: (g: GenreResponse) => void;
  onConfirm: (kind: "deactivate" | "delete", g: GenreResponse) => void;
}

function GenreRow({ node, canManage, onEdit, onAddChild, onConfirm }: RowProps) {
  const [open, setOpen] = useState(node.depth === 0);
  const hasChildren = node.children.length > 0;
  const queryClient = useQueryClient();

  const restore = useMutation({
    mutationFn: () =>
      genresApi.update(node.id, {
        code: node.code,
        name: node.name,
        description: node.description,
        displayOrder: node.displayOrder,
        active: true,
        parentGenreId: node.parentGenreId,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.genres });
      void queryClient.invalidateQueries({ queryKey: queryKeys.stats });
      toast.success(`${node.name} is active again`);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  return (
    <li className={cn(node.depth === 0 && "border-b border-rule")}>
      {/* Indent is 14px a level on phones and 28px from sm, so deep branches keep room for their names. */}
      <div
        className={cn(
          "group flex items-center gap-2.5 py-5 pl-[calc(var(--depth)*0.875rem)] sm:gap-4 sm:py-6 sm:pl-[calc(var(--depth)*2.25rem)]",
          node.depth > 0 && "py-2 sm:py-2",
        )}
        style={{ "--depth": node.depth } as React.CSSProperties}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label={open ? `Collapse ${node.name}` : `Expand ${node.name}`}
            className="relative inline-flex size-7 shrink-0 items-center justify-center rounded text-muted hover:bg-sunk hover:text-ink pointer-coarse:after:absolute pointer-coarse:after:-inset-2"
          >
            <ChevronRight className={cn("size-4 transition-transform duration-200", open && "rotate-90")} />
          </button>
        ) : (
          <span className="size-7 shrink-0" aria-hidden="true">
            {node.depth > 0 && <span className="ml-3 block h-full w-px bg-rule" />}
          </span>
        )}

        <div className={cn("min-w-0 flex-1", !node.active && "opacity-60")}>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <Link
              href={`/books?genreId=${node.id}`}
              className={cn("tap min-w-0 font-display text-ink wrap-break-word hover:text-accent", "transition-colors", node.depth === 0 ? "text-[2rem] leading-none sm:text-5xl" : "text-[1.375rem] leading-tight sm:text-2xl")}
            >
              {node.name}
            </Link>
            {canManage && <span className="min-w-0 text-xs text-muted tnum wrap-anywhere">{node.code}</span>}
            {!node.active && <Badge>Inactive</Badge>}
            {hasChildren && (
              <span className="text-sm text-muted">
                {node.children.length} sub-genre{node.children.length === 1 ? "" : "s"}
              </span>
            )}
          </div>
          {node.description && node.depth === 0 && <p className="mt-2 max-w-[70ch] text-muted line-clamp-2">{node.description}</p>}
        </div>

        {canManage && (
          <div className="flex shrink-0 items-center gap-1">
            <span className="mr-2 hidden text-xs text-muted tnum sm:inline" title="Display order">
              #{node.displayOrder}
            </span>
            <Dropdown.Root>
              <Dropdown.Trigger
                className="inline-flex size-9 items-center justify-center rounded-md text-muted hover:bg-sunk hover:text-ink data-[state=open]:bg-sunk pointer-coarse:size-11"
                aria-label={`Actions for ${node.name}`}
              >
                <MoreHorizontal className="size-4" />
              </Dropdown.Trigger>
              <Dropdown.Portal>
                <Dropdown.Content
                  align="end"
                  sideOffset={6}
                  collisionPadding={12}
                  className="z-50 min-w-52 max-w-[calc(100vw-1.5rem)] origin-(--radix-dropdown-menu-content-transform-origin) border border-rule-strong bg-surface p-1 shadow-pop data-[state=open]:animate-menu-in data-[state=closed]:animate-menu-out"
                >
                  <MenuItem icon={Pencil} onSelect={() => onEdit(node)}>Edit</MenuItem>
                  <MenuItem icon={Plus} onSelect={() => onAddChild(node)}>Add sub-genre</MenuItem>
                  {node.active ? (
                    <MenuItem icon={ArchiveX} onSelect={() => onConfirm("deactivate", node)}>Deactivate</MenuItem>
                  ) : (
                    <MenuItem icon={ArchiveRestore} onSelect={() => restore.mutate()}>Reactivate</MenuItem>
                  )}
                  <Dropdown.Separator className="my-1 h-px bg-rule" />
                  <MenuItem icon={Trash2} danger onSelect={() => onConfirm("delete", node)}>Delete permanently</MenuItem>
                </Dropdown.Content>
              </Dropdown.Portal>
            </Dropdown.Root>
          </div>
        )}
      </div>

      <AnimatePresence initial={false}>
        {hasChildren && open && (
          <motion.ul
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
            className="overflow-hidden pb-4"
          >
            {node.children.map((c) => (
              <GenreRow key={c.id} node={c} canManage={canManage} onEdit={onEdit} onAddChild={onAddChild} onConfirm={onConfirm} />
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </li>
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
