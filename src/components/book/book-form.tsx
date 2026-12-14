"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { booksApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import type { BookResponse, CreateBookRequest, UpdateBookRequest } from "@/lib/api/types";
import { bookSchema, bookUpdateSchema, type BookFormValues } from "@/lib/validation";
import { applyFieldErrors, queryKeys, useGenreOptions } from "@/lib/hooks";
import { todayIso } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input, Select, Switch, Textarea } from "@/components/ui/field";
import { Panel, PanelHeader } from "@/components/ui/misc";
import { BookCover } from "./book-cover";

const FIELDS = [
  "isbn", "title", "author", "genreId", "publisher", "publishedDate", "language",
  "pages", "description", "totalCopies", "availableCopies", "price", "coverImageUrl", "active",
] as const;

function toDefaults(book?: BookResponse): BookFormValues {
  if (!book) {
    return {
      isbn: "", title: "", author: "", genreId: undefined as unknown as number, publisher: "", publishedDate: "",
      language: "English", pages: undefined as unknown as number, description: "",
      totalCopies: 1, availableCopies: 1, price: undefined as unknown as number, coverImageUrl: "", active: true,
    };
  }
  return {
    isbn: book.isbn, title: book.title, author: book.author, genreId: book.genreId, publisher: book.publisher ?? "",
    publishedDate: book.publishedDate, language: book.language, pages: book.pages, description: book.description,
    totalCopies: book.totalCopies, availableCopies: book.availableCopies, price: Number(book.price),
    coverImageUrl: book.coverImageUrl ?? "", active: book.active,
  };
}

function toCreatePayload(v: BookFormValues): CreateBookRequest {
  return {
    isbn: v.isbn.trim(),
    title: v.title.trim(),
    author: v.author.trim(),
    genreId: v.genreId,
    publisher: v.publisher?.trim() || undefined,
    publishedDate: v.publishedDate,
    language: v.language.trim(),
    pages: v.pages,
    description: v.description.trim(),
    totalCopies: v.totalCopies,
    availableCopies: v.availableCopies,
    price: v.price,
    coverImageUrl: v.coverImageUrl?.trim() || undefined,
  };
}

/** PATCH only what changed. Note: the API ignores nulls, so optional text can be changed but not cleared. */
function toPatch(v: BookFormValues, original: BookResponse): UpdateBookRequest {
  const next = { ...toCreatePayload(v), active: v.active };
  const prev = toDefaults(original);
  const patch: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(next)) {
    const before = (prev as Record<string, unknown>)[k];
    const normBefore = typeof before === "string" ? before.trim() || undefined : before;
    if (val !== normBefore) patch[k] = val;
  }
  return patch as UpdateBookRequest;
}

export function BookForm({ book }: { book?: BookResponse }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isEdit = !!book;
  const { options: genres, isPending: genresLoading } = useGenreOptions("all");
  const [formError, setFormError] = useState<string | null>(null);

  const { register, handleSubmit, control, formState, setError, setValue, getValues, reset } = useForm<BookFormValues>({
    resolver: zodResolver(isEdit ? bookUpdateSchema : bookSchema),
    defaultValues: toDefaults(book),
    mode: "onTouched",
  });
  const errors = formState.errors;
  const [title, author, genreId, coverImageUrl, isbn, description, active] = useWatch({
    control,
    name: ["title", "author", "genreId", "coverImageUrl", "isbn", "description", "active"],
  });
  const genreName = genres.find((g) => g.id === Number(genreId))?.name;

  // The genre list arrives after the form: once its options exist, show the chosen one again.
  const genreCount = genres.length;
  useEffect(() => {
    if (genreCount > 0) {
      const current = getValues("genreId");
      if (current !== undefined && !Number.isNaN(current)) setValue("genreId", current);
    }
  }, [genreCount, getValues, setValue]);

  const save = useMutation({
    mutationFn: async (v: BookFormValues) => {
      if (!book) return booksApi.create(toCreatePayload(v));
      const patch = toPatch(v, book);
      if (Object.keys(patch).length === 0) return book;
      return booksApi.update(book.id, patch);
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.bookSearches });
      void queryClient.invalidateQueries({ queryKey: queryKeys.stats });
      queryClient.setQueryData(queryKeys.book(saved.id), saved);
      toast.success(isEdit ? "Changes saved" : "Book added", { description: saved.title });
      // Cache Components keeps visited routes mounted (hidden); clear the add form so it's empty next time.
      if (!isEdit) reset(toDefaults());
      router.push(`/books/${saved.id}`);
    },
    onError: (err) => {
      const msg = errorMessage(err);
      if (/already exists/i.test(msg)) return setError("isbn", { message: "A book with this ISBN is already in the catalogue" });
      if (/available copies/i.test(msg)) return setError("availableCopies", { message: msg });
      if (/genre not found/i.test(msg)) return setError("genreId", { message: "That genre no longer exists" });
      if (!applyFieldErrors(err, setError, FIELDS, { availableCopiesValid: "availableCopies" })) setFormError(msg);
      else setFormError("Some details need fixing. Check the highlighted fields.");
    },
  });

  const onSubmit = handleSubmit(
    (v) => {
      setFormError(null);
      save.mutate(v);
    },
    () => setFormError("Some details need fixing. Check the highlighted fields."),
  );

  const numberOpts = { valueAsNumber: true } as const;

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_17rem] xl:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="min-w-0 space-y-5">
        <FormError message={formError} />

        <Section title="Identification" description="How the book is found and told apart.">
          <Field label="Title" error={errors.title?.message} className="sm:col-span-2">
            <Input autoFocus={!isEdit} {...register("title")} />
          </Field>
          <Field label="Author" error={errors.author?.message}>
            <Input {...register("author")} />
          </Field>
          <Field label="ISBN" error={errors.isbn?.message} hint="10 or 13 digits, no hyphens">
            <Input
              inputMode="numeric"
              className="font-mono tnum"
              {...register("isbn", {
                onChange: (e) => setValue("isbn", e.target.value.replace(/[\s-]/g, "").toUpperCase()),
              })}
            />
          </Field>
        </Section>

        <Section title="Classification" description="Where it sits in the catalogue.">
          <Field label="Genre" error={errors.genreId?.message}>
            <Select disabled={genresLoading} {...register("genreId", numberOpts)}>
              <option value="">{genresLoading ? "Loading genres…" : genres.length ? "Choose a genre" : "No genres yet: create one first"}</option>
              {genres.map((g) => (
                <option key={g.id} value={g.id}>
                  {"\u2002".repeat(g.depth * 2)}
                  {g.name}
                  {!g.active ? " (inactive)" : ""}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Language" error={errors.language?.message}>
            <Input {...register("language")} />
          </Field>
          <Field label="Publisher" optional error={errors.publisher?.message}>
            <Input {...register("publisher")} />
          </Field>
          <Field label="Published" error={errors.publishedDate?.message}>
            <Input type="date" max={todayIso()} {...register("publishedDate")} />
          </Field>
        </Section>

        <Section title="Holdings" description="Copies on the shelf, length and price.">
          <Field label="Total copies" error={errors.totalCopies?.message}>
            <Input type="number" min={isEdit ? 0 : 1} inputMode="numeric" className="tnum" {...register("totalCopies", numberOpts)} />
          </Field>
          <Field label="Available now" error={errors.availableCopies?.message} hint="Can't be more than the total">
            <Input type="number" min={0} inputMode="numeric" className="tnum" {...register("availableCopies", numberOpts)} />
          </Field>
          <Field label="Pages" error={errors.pages?.message}>
            <Input type="number" min={1} max={100000} inputMode="numeric" className="tnum" {...register("pages", numberOpts)} />
          </Field>
          <Field label="Price" error={errors.price?.message}>
            <Input type="number" min={0} step="0.01" inputMode="decimal" className="tnum" {...register("price", numberOpts)} />
          </Field>
        </Section>

        <Section title="Description and cover" description="What members read about the book, and its picture.">
          <Field
            label="Description"
            error={errors.description?.message}
            className="sm:col-span-2"
            hint={<span className="tnum">{(description ?? "").length.toLocaleString("en")} / 2,000 characters, at least 10</span>}
          >
            <Textarea rows={6} maxLength={2000} {...register("description")} />
          </Field>
          <Field
            label="Cover image URL"
            optional
            error={errors.coverImageUrl?.message}
            className="sm:col-span-2"
            hint={isEdit ? "Leave empty to use a generated cover. An existing URL can be replaced but not removed." : "Leave empty to use a generated cover."}
          >
            <Input type="url" placeholder="https://…" {...register("coverImageUrl")} />
          </Field>
        </Section>

        {isEdit && (
          <Panel className="px-4 py-4 sm:px-5">
            <Switch
              checked={!!active}
              onChange={(v) => setValue("active", v, { shouldDirty: true })}
              label="Listed in the catalogue"
              description="Turn off to withdraw the book. Members won't see it, but its record is kept."
            />
          </Panel>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
          <Button variant="secondary" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            {isEdit ? "Save changes" : "Add book"}
          </Button>
        </div>
      </div>

      {/* Below lg the preview sits above the form as a compact row (small cover beside its caption)
          so the first fields stay near the top of a phone screen. */}
      <aside className="order-first lg:order-none">
        <Panel className="lg:sticky lg:top-[calc(var(--header)+1.5rem)]">
          <PanelHeader title="Preview" className="hidden lg:flex" />
          <div className="flex items-center gap-4 p-4 sm:gap-5 sm:p-5 lg:block">
            <div className="w-20 shrink-0 sm:w-24 lg:mx-auto lg:w-full lg:max-w-[13rem]">
              <BookCover
                title={title?.trim() || "Untitled"}
                author={author?.trim() || "Author"}
                genre={genreName}
                seed={`${title?.trim() || "Untitled"}|${isbn || ""}`}
                coverImageUrl={coverImageUrl && /^https?:\/\//i.test(coverImageUrl) ? coverImageUrl : null}
              />
            </div>
            <div className="min-w-0 lg:mt-4">
              <p className="text-sm font-medium text-ink lg:hidden">Preview</p>
              <p className="mt-0.5 text-[0.8125rem] leading-5 text-muted lg:mt-0">
                Without a cover image, each book gets a binding generated from its title and ISBN.
              </p>
            </div>
          </div>
        </Panel>
      </aside>
    </form>
  );
}

/** One card of the form: a titled group of fields, two to a row where there is room. */
function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <Panel>
      <fieldset className="min-w-0">
        {/* A floated legend is laid out like any block, so it can be the card's title row. */}
        <legend className="float-left w-full border-b border-rule px-4 py-3 sm:px-5">
          <span className="block text-[0.9375rem] font-semibold text-ink">{title}</span>
          {description && <span className="block text-[0.8125rem] text-muted">{description}</span>}
        </legend>
        <div className="clear-both grid gap-x-4 gap-y-5 p-4 sm:grid-cols-2 sm:p-5">{children}</div>
      </fieldset>
    </Panel>
  );
}
