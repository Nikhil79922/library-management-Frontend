"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArchiveRestore, ArchiveX, ChevronLeft, Pencil, Trash2 } from "lucide-react";
import { booksApi } from "@/lib/api/endpoints";
import { ApiError, errorMessage } from "@/lib/api/client";
import type { BookResponse } from "@/lib/api/types";
import { queryKeys, useBook } from "@/lib/hooks";
import { useSession } from "@/lib/auth/use-session";
import { cn, formatDate, formatNumber, formatPrice } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Badge, EmptyState, Lines } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/spinner";
import { BookCover } from "@/components/book/book-cover";
import { CopiesMeter } from "@/components/book/book-bits";
import { Borrow } from "@/components/member/borrow";
import { Ledger } from "@/components/member/section";

/** Small back link; on touch screens padding (offset by margins) gives it a 44px tap area. */
export const backLink =
  "mb-8 inline-flex max-w-full items-center gap-1 text-sm text-muted hover:text-ink pointer-coarse:-mt-3 pointer-coarse:mb-5 pointer-coarse:py-3";

export function useBookId() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

const detailGrid = "grid gap-y-10 md:grid-cols-[14rem_minmax(0,1fr)] md:gap-x-12 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-x-20 xl:grid-cols-[26rem_minmax(0,1fr)] xl:gap-x-28";

export function BookDetailSkeleton() {
  return (
    <div className={detailGrid}>
      <Skeleton className="aspect-[2/3] w-52 sm:w-64 md:w-full" />
      <div className="space-y-5">
        <Skeleton className="h-20 w-4/5" />
        <Skeleton className="h-20 w-1/2" />
        <Skeleton className="h-6 w-1/3" />
        <Skeleton className="mt-12 h-32 w-full" />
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

/** Titles are set as large as their length allows. */
function titleSize(title: string) {
  if (title.length <= 16) return "text-[clamp(3rem,8.5vw,8rem)]";
  if (title.length <= 38) return "text-[clamp(2.75rem,6.5vw,6rem)]";
  return "text-[clamp(2.25rem,4.5vw,4.25rem)]";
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
        {/* Unveiled with a backwards fill only: once it's done the clip goes, and the cover's shadow shows. */}
        <div className="w-52 animate-[unveil_1300ms_cubic-bezier(0.16,1,0.3,1)_100ms_backwards] sm:w-64 md:w-full">
          <div className="md:sticky md:top-28">
            <BookCover
              title={book.title}
              author={book.author}
              genre={book.genreName}
              seed={`${book.title}|${book.isbn}`}
              coverImageUrl={book.coverImageUrl}
              priority
              className={book.active ? undefined : "saturate-50"}
            />
          </div>
        </div>

        <div className="min-w-0">
          {!book.active && (
            <Badge tone="neutral" className="mb-5">
              Withdrawn from the catalogue
            </Badge>
          )}
          <h1 className={cn("font-display leading-[0.95] text-ink text-balance wrap-break-word", titleSize(book.title))}>
            <Lines lines={[book.title]} />
          </h1>
          <p className="mt-6 animate-rise text-lg text-muted wrap-break-word [animation-delay:220ms] sm:text-xl">
            <Link href={`/books?author=${encodeURIComponent(book.author)}`} className="draw-link py-2.5 text-ink hover:text-accent">
              {book.author}
            </Link>
            <span className="mr-2">, filed under</span>
            <Link href={`/books?genreId=${book.genreId}`} className="draw-link py-2.5 text-ink hover:text-accent">
              {book.genreName}
            </Link>
          </p>

          <section className="mt-10 border-y border-rule py-7 sm:mt-14" aria-labelledby="availability-heading">
            <h2 id="availability-heading" className="sr-only">
              Availability
            </h2>
            <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-4">
              <p className="text-muted">
                <span className="mr-2 font-display text-3xl leading-none text-ink tnum">
                  {book.availableCopies} of {book.totalCopies}
                </span>
                {book.totalCopies === 1 ? "copy" : "copies"} on the shelf{out > 0 ? `, ${out} out` : ""}
              </p>
              <CopiesMeter available={book.availableCopies} total={book.totalCopies} className="max-w-[16rem]" />
            </div>
            {!canManage && (
              <div className="mt-6">
                <Borrow book={book} />
              </div>
            )}
          </section>

          <section aria-labelledby="about-heading" className="mt-12 sm:mt-16">
            <h2 id="about-heading" className="sr-only">
              About this book
            </h2>
            <p className="max-w-[62ch] whitespace-pre-line font-display text-[1.375rem] leading-[1.5] tracking-normal text-ink-soft wrap-break-word sm:text-[1.5rem]">
              {book.description}
            </p>
          </section>

          <section aria-labelledby="record-heading" className="mt-14 sm:mt-20">
            <h2 id="record-heading" className="font-display text-3xl leading-none text-ink">
              Catalogue record
            </h2>
            <div className="mt-6 grid xl:grid-cols-2 xl:gap-x-14">
              <Ledger
                rows={[
                  ["ISBN", book.isbn],
                  ["Publisher", book.publisher || "—"],
                  ["Published", formatDate(book.publishedDate)],
                  ["Language", book.language],
                ]}
              />
              <Ledger
                className="max-xl:border-t-0"
                rows={[
                  ["Pages", formatNumber(book.pages)],
                  ["Price", formatPrice(book.price)],
                  ["Added", formatDate(book.createdAt)],
                  ["Updated", formatDate(book.updatedAt)],
                ]}
              />
            </div>
          </section>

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
    <section className="mt-14 sm:mt-20" aria-labelledby="staff-heading">
      <h2 id="staff-heading" className="font-display text-3xl leading-none text-ink">
        Manage this book
      </h2>
      <div className="mt-6 flex flex-wrap gap-2">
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
