"use client";

import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { genresApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import type { GenreRequest, GenreResponse } from "@/lib/api/types";
import { genreSchema, type GenreFormValues } from "@/lib/validation";
import { applyFieldErrors, buildGenreTree, flattenTree, queryKeys, type GenreNode } from "@/lib/hooks";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, FormError, Input, Select, Switch, Textarea } from "@/components/ui/field";

export type GenreDialogState =
  | { mode: "create"; parentId?: number | null }
  | { mode: "edit"; genre: GenreResponse }
  | null;

function descendantIds(node: GenreNode | undefined): Set<number> {
  const out = new Set<number>();
  const walk = (n: GenreNode) => {
    out.add(n.id);
    n.children.forEach(walk);
  };
  if (node) walk(node);
  return out;
}

export function GenreDialog({
  state,
  onClose,
  allGenres,
}: {
  state: GenreDialogState;
  onClose: () => void;
  allGenres: GenreResponse[];
}) {
  return (
    <Dialog open={state !== null} onOpenChange={(o) => !o && onClose()}>
      {state && (
        <DialogContent
          title={state.mode === "edit" ? `Edit ${state.genre.name}` : state.parentId ? "New sub-genre" : "New genre"}
          description={state.mode === "edit" ? `Code ${state.genre.code}` : "Genres group books in the catalogue. Nest them to build sub-genres."}
        >
          <GenreForm key={state.mode === "edit" ? state.genre.id : `new-${state.parentId ?? ""}`} state={state} onDone={onClose} allGenres={allGenres} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function GenreForm({
  state,
  onDone,
  allGenres,
}: {
  state: NonNullable<GenreDialogState>;
  onDone: () => void;
  allGenres: GenreResponse[];
}) {
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const editing = state.mode === "edit" ? state.genre : null;

  const nextOrder = useMemo(() => {
    const parentId = state.mode === "create" ? (state.parentId ?? null) : null;
    const siblings = allGenres.filter((g) => (g.parentGenreId ?? null) === parentId);
    return siblings.length ? Math.max(...siblings.map((g) => g.displayOrder)) + 1 : 0;
  }, [allGenres, state]);

  const { register, handleSubmit, formState, setError, setValue, control } = useForm<GenreFormValues>({
    resolver: zodResolver(genreSchema),
    defaultValues: editing
      ? {
          code: editing.code,
          name: editing.name,
          description: editing.description ?? "",
          displayOrder: editing.displayOrder,
          active: editing.active,
          parentGenreId: editing.parentGenreId,
        }
      : {
          code: "",
          name: "",
          description: "",
          displayOrder: nextOrder,
          active: true,
          parentGenreId: state.mode === "create" ? (state.parentId ?? null) : null,
        },
  });
  const active = useWatch({ control, name: "active" });

  // A genre can't become its own ancestor.
  const parentOptions = useMemo(() => {
    const tree = buildGenreTree(allGenres);
    const flat = flattenTree(tree);
    const blocked = editing ? descendantIds(flat.find((n) => n.id === editing.id)) : new Set<number>();
    return flat.filter((n) => !blocked.has(n.id));
  }, [allGenres, editing]);

  const save = useMutation({
    mutationFn: (v: GenreFormValues) => {
      const body: GenreRequest = {
        code: v.code.trim().toUpperCase(),
        name: v.name.trim(),
        description: v.description?.trim() || null,
        displayOrder: v.displayOrder,
        active: v.active,
        parentGenreId: v.parentGenreId,
      };
      return editing ? genresApi.update(editing.id, body) : genresApi.create(body);
    },
    onSuccess: (g) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.genres });
      void queryClient.invalidateQueries({ queryKey: queryKeys.stats });
      void queryClient.invalidateQueries({ queryKey: queryKeys.books });
      toast.success(editing ? "Genre saved" : "Genre created", { description: g.name });
      onDone();
    },
    onError: (err) => {
      const msg = errorMessage(err);
      if (/code/i.test(msg) && /constraint|exists|duplicate/i.test(msg)) {
        setError("code", { message: "Another genre already uses this code" });
        return;
      }
      if (!applyFieldErrors(err, setError, ["code", "name", "description", "displayOrder", "active", "parentGenreId"])) setFormError(msg);
    },
  });

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={handleSubmit((v) => {
        setFormError(null);
        save.mutate(v);
      })}
    >
      <FormError message={formError} />
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_9rem]">
        <Field label="Name" error={formState.errors.name?.message}>
          <Input autoFocus {...register("name")} />
        </Field>
        <Field label="Code" error={formState.errors.code?.message}>
          <Input
            className="uppercase tnum"
            autoCapitalize="characters"
            spellCheck={false}
            {...register("code", { onChange: (e) => setValue("code", e.target.value.toUpperCase().replace(/\s+/g, "_")) })}
          />
        </Field>
      </div>
      <Field label="Description" optional error={formState.errors.description?.message}>
        <Textarea rows={3} maxLength={500} {...register("description")} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_9rem]">
        <Field label="Parent genre" error={formState.errors.parentGenreId?.message}>
          <Select {...register("parentGenreId", { setValueAs: (v) => (v === "" || v === null ? null : Number(v)) })}>
            <option value="">None (top level)</option>
            {parentOptions.map((g) => (
              <option key={g.id} value={g.id}>
                {" ".repeat(g.depth * 2)}
                {g.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Display order" error={formState.errors.displayOrder?.message} hint="Lower comes first">
          <Input type="number" min={0} inputMode="numeric" className="tnum" {...register("displayOrder", { valueAsNumber: true })} />
        </Field>
      </div>
      <div className="rounded-lg border border-rule p-4">
        <Switch
          checked={active}
          onChange={(v) => setValue("active", v, { shouldDirty: true })}
          label="Active"
          description="Inactive genres are hidden from members."
        />
      </div>
      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={save.isPending}>
          {editing ? "Save genre" : "Create genre"}
        </Button>
      </div>
    </form>
  );
}
