"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { toast } from "sonner";
import { ArchiveRestore, ArchiveX, ChevronLeft, Pencil, Trash2 } from "lucide-react";
import { booksApi } from "@/lib/api/endpoints";
import { ApiError, errorMessage } from "@/lib/api/client";
import type { BookResponse } from "@/lib/api/types";
import { queryKeys, useBook } from "@/lib/hooks";
import { useSession } from "@/lib/auth/use-session";
import { formatDate, formatNumber, formatPrice } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Badge, EmptyState } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/spinner";
import { BookCover } from "@/components/book/book-cover";
import { CopiesMeter } from "@/components/book/book-bits";

/** Small back link; on touch screens padding (offset by margins) gives it a 44px tap area. */
export const backLink =
  "mb-8 inline-flex max-w-full items-center gap-1 text-sm text-muted hover:text-ink pointer-coarse:-mt-3 pointer-coarse:mb-5 pointer-coarse:py-3";

export function useBookId() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// The cover column widens only at xl: beside the app sidebar at lg, a 17rem cover left the record ~330px.
const detailGrid = "grid gap-8 sm:gap-10 md:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[17rem_minmax(0,1fr)] xl:gap-16";

export function BookDetailSkeleton() {
  return (
    <div className={detailGrid}>
      <Skeleton className="mx-auto aspect-[2/3] w-48 sm:w-60 md:mx-0 md:w-full" />
      <div className="space-y-4">
        <Skeleton className="h-12 w-3/4" />
        <Skeleton className="h-5 w-1/3" />
        <Skeleton className="mt-8 h-32 w-full" />
      </div>
    </div>
  );
}

export function BookDetail() {
  const id = useBookId();
  const book = useBook(id);

  if (id === null || (book.error instanceof ApiError && book.error.status === 404)) {
    return (
      <EmptyState
        className="mt-10"
        title="This book isn't in the catalogue"
        description="It may have been deleted, or the link is wrong."
        action={<ButtonLink href="/books">Back to the catalogue</ButtonLink>}
      />
    );
  }
  if (book.isPending) return <BookDetailSkeleton />;
  if (book.isError)
    return (
      <EmptyState
        className="mt-10"
        title="Couldn't load this book"
        description={errorMessage(book.error)}
        action={<Button variant="secondary" onClick={() => book.refetch()}>Try again</Button>}
      />
    );

  return <BookView book={book.data} />;
}

function BookView({ book }: { book: BookResponse }) {
  const { canManage } = useSession();
  const out = book.totalCopies - book.availableCopies;

  return (
    <article>
      <Link href="/books" className={backLink}>
        <ChevronLeft className="size-4" /> Catalogue
      </Link>

      <div className={detailGrid}>
        <motion.div
          initial={{ opacity: 0, y: 12, rotate: -1.5 }}
          animate={{ opacity: 1, y: 0, rotate: 0 }}
          transition={{ type: "spring", stiffness: 200, damping: 22 }}
          className="mx-auto w-48 sm:w-60 md:mx-0 md:w-full"
        >
          <BookCover
            title={book.title}
            author={book.author}
            genre={book.genreName}
            seed={`${book.title}|${book.isbn}`}
            coverImageUrl={book.coverImageUrl}
            priority
            className={book.active ? undefined : "saturate-50"}
          />
        </motion.div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/books?genreId=${book.genreId}`}
              className="inline-flex max-w-full pointer-coarse:-my-2.5 pointer-coarse:py-2.5"
            >
              <Badge tone="green" className="truncate hover:border-green/50">{book.genreName}</Badge>
            </Link>
            {!book.active && <Badge tone="neutral">Withdrawn from the catalogue</Badge>}
          </div>
          <h1 className="mt-4 font-display text-[2.25rem] leading-[1.08] text-pretty text-ink wrap-break-word sm:text-4xl sm:leading-[1.05] xl:text-5xl">
            {book.title}
          </h1>
          <p className="mt-3 text-lg text-ink-soft wrap-break-word">
            by{" "}
            <Link href={`/books?author=${encodeURIComponent(book.author)}`} className="underline decoration-rule-strong underline-offset-4 hover:decoration-green pointer-coarse:py-2.5">
              {book.author}
            </Link>
          </p>

          <section className="mt-8 border-y border-rule py-5" aria-labelledby="availability-heading">
            <h2 id="availability-heading" className="sr-only">
              Availability
            </h2>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="font-display text-3xl text-ink tnum">
                  {book.availableCopies} <span className="text-xl text-muted">of {book.totalCopies}</span>
                </p>
                <p className="mt-1 text-sm text-muted">
                  {book.availableCopies === 0
                    ? "No copies on the shelf right now"
                    : `${book.availableCopies === 1 ? "copy" : "copies"} on the shelf${out > 0 ? `, ${out} out` : ""}`}
                </p>
              </div>
              <CopiesMeter available={book.availableCopies} total={book.totalCopies} className="max-w-[16rem]" />
            </div>
          </section>

          <div className="mt-8 grid gap-10 xl:grid-cols-[minmax(0,1fr)_17rem]">
            <section aria-labelledby="about-heading">
              <h2 id="about-heading" className="font-display text-xl text-ink">
                About this book
              </h2>
              <p className="mt-3 max-w-[65ch] whitespace-pre-line font-display text-[1.0625rem] leading-[1.7] text-ink-soft wrap-break-word sm:text-[1.125rem]">
                {book.description}
              </p>
            </section>

            <section aria-labelledby="record-heading" className="rounded-lg border border-rule bg-surface">
              <h2 id="record-heading" className="border-b border-rule px-4 py-3 text-sm font-medium text-ink">
                Catalogue record
              </h2>
              <dl className="ruled px-4 text-sm">
                {[
                  ["ISBN", <span key="i" className="tnum">{book.isbn}</span>],
                  ["Publisher", book.publisher || "—"],
                  ["Published", formatDate(book.publishedDate)],
                  ["Language", book.language],
                  ["Pages", <span key="p" className="tnum">{formatNumber(book.pages)}</span>],
                  ["Price", <span key="pr" className="tnum">{formatPrice(book.price)}</span>],
                  ["Added", formatDate(book.createdAt)],
                  ["Updated", formatDate(book.updatedAt)],
                ].map(([k, v]) => (
                  <div key={k as string} className="flex h-10 items-center justify-between gap-4">
                    <dt className="shrink-0 text-muted">{k}</dt>
                    {/* One ruled line per field, so long values truncate; the title shows them in full. */}
                    <dd className="min-w-0 truncate text-right text-ink" title={typeof v === "string" ? v : undefined}>
                      {v}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>

          {canManage && <StaffActions book={book} />}
        </div>
      </div>
    </article>
  );
}

function StaffActions({ book }: { book: BookResponse }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [confirm, setConfirm] = useState<"deactivate" | "delete" | null>(null);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.books });
    void queryClient.invalidateQueries({ queryKey: queryKeys.stats });
  };

  const setActive = useMutation({
    mutationFn: async (active: boolean) => {
      if (active) await booksApi.update(book.id, { active: true });
      else await booksApi.deactivate(book.id);
    },
    onSuccess: (_d, active) => {
      invalidate();
      setConfirm(null);
      toast.success(active ? "Book restored to the catalogue" : "Book withdrawn", {
        description: active ? "Members can see it again." : "It's hidden from members. You can restore it any time.",
      });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const remove = useMutation({
    mutationFn: () => booksApi.hardDelete(book.id),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: queryKeys.book(book.id) });
      invalidate();
      toast.success(`Deleted "${book.title}"`);
      router.replace("/books");
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  return (
    <section className="mt-12 border-t border-rule pt-6" aria-labelledby="staff-heading">
      <h2 id="staff-heading" className="text-sm font-medium text-ink">
        Manage this book
      </h2>
      <div className="mt-3 flex flex-wrap gap-2">
        <ButtonLink href={`/books/${book.id}/edit`} variant="secondary">
          <Pencil className="size-4" /> Edit details
        </ButtonLink>
        {book.active ? (
          <Button variant="secondary" onClick={() => setConfirm("deactivate")}>
            <ArchiveX className="size-4" /> Withdraw
          </Button>
        ) : (
          <Button variant="secondary" loading={setActive.isPending} onClick={() => setActive.mutate(true)}>
            <ArchiveRestore className="size-4" /> Restore
          </Button>
        )}
        <Button variant="quiet-danger" onClick={() => setConfirm("delete")}>
          <Trash2 className="size-4" /> Delete permanently
        </Button>
      </div>

      <ConfirmDialog
        open={confirm === "deactivate"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Withdraw this book?"
        description="It will be hidden from members and left out of catalogue totals. Its record is kept, so you can restore it later."
        confirmLabel="Withdraw book"
        tone="primary"
        loading={setActive.isPending}
        onConfirm={() => setActive.mutate(false)}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Delete this book permanently?"
        description={
          <>
            <strong className="font-medium text-ink">{book.title}</strong> and its catalogue record will be removed. This
            can&rsquo;t be undone. To hide it but keep the record, withdraw it instead.
          </>
        }
        confirmText={book.isbn}
        confirmLabel="Delete permanently"
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </section>
  );
}
