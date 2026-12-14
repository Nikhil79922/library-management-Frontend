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
import { cn, formatDate, formatNumber, formatPrice, formatYear } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Badge, EmptyState, Panel, PanelHeader } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/spinner";
import { BookCover } from "@/components/book/book-cover";
import { BookStatusBadge, CopiesMeter } from "@/components/book/book-bits";
import { CoverTarget } from "@/components/motion/cover-morph";
import { Borrow } from "@/components/member/borrow";

/** Small back link; on touch screens padding (offset by margins) gives it a 44px tap area. */
export const backLink =
  "mb-5 inline-flex max-w-full items-center gap-1 text-sm text-muted transition-colors hover:text-ink pointer-coarse:-mt-3 pointer-coarse:mb-2 pointer-coarse:py-3";

export function useBookId() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

const detailGrid = "grid gap-y-6 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-x-8 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-x-10 xl:grid-cols-[18rem_minmax(0,1fr)]";

export function BookDetailSkeleton() {
  return (
    <div className={cn(detailGrid, "pt-10")}>
      <Skeleton className="aspect-[2/3] w-40 sm:w-48 md:w-full" />
      <div className="min-w-0 space-y-6">
        <div className="space-y-3">
          <Skeleton className="h-8 w-3/5" />
          <Skeleton className="h-5 w-1/3" />
        </div>
        <Skeleton className="h-28 w-full rounded-lg" />
        <Skeleton className="h-48 w-full rounded-lg" />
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
  const year = formatYear(book.publishedDate);

  const about = (
    <Panel>
      <PanelHeader id="about-heading" title="About this book" />
      <p className="max-w-[72ch] whitespace-pre-line px-4 py-4 text-[0.9375rem] leading-7 text-ink-soft wrap-break-word sm:px-5">
        {book.description}
      </p>
    </Panel>
  );

  const record = (
    <Panel>
      <PanelHeader id="record-heading" title="Catalogue record" />
      <Facts
        rows={[
          ["ISBN", <span key="isbn" className="font-mono text-[0.8125rem]">{book.isbn}</span>],
          ["Genre", <Link key="genre" href={`/books?genreId=${book.genreId}`} className="tap text-accent hover:underline">{book.genreName}</Link>],
          ["Publisher", book.publisher || "—"],
          ["Published", formatDate(book.publishedDate)],
          ["Language", book.language],
          ["Pages", formatNumber(book.pages)],
          ["Price", formatPrice(book.price)],
          ["Copies", `${formatNumber(book.availableCopies)} available of ${formatNumber(book.totalCopies)}`],
          ["Added", formatDate(book.createdAt)],
          ["Updated", formatDate(book.updatedAt)],
        ]}
      />
    </Panel>
  );

  return (
    <article>
      <Link href="/books" className={backLink}>
        <ChevronLeft className="size-4" /> Catalogue
      </Link>

      <div className={detailGrid}>
        <div className="w-40 sm:w-48 md:w-full">
          <div className="md:sticky md:top-[calc(var(--header)+1.5rem)]">
            <CoverTarget bookId={book.id}>
              <BookCover
                title={book.title}
                author={book.author}
                genre={book.genreName}
                seed={`${book.title}|${book.isbn}`}
                coverImageUrl={book.coverImageUrl}
                priority
                className={book.active ? undefined : "saturate-50"}
              />
            </CoverTarget>
          </div>
        </div>

        <div className="min-w-0 space-y-5">
          <header className="animate-rise [animation-duration:450ms]">
            {!book.active && (
              <Badge tone="neutral" className="mb-3">
                Withdrawn from the catalogue
              </Badge>
            )}
            <h1 className="text-2xl font-semibold tracking-tight text-ink text-balance wrap-break-word sm:text-3xl sm:leading-10">{book.title}</h1>
            <p className="mt-1.5 text-[0.9375rem] text-muted wrap-break-word">
              by{" "}
              <Link href={`/books?author=${encodeURIComponent(book.author)}`} className="font-medium text-ink-soft underline-offset-4 hover:text-accent hover:underline">
                {book.author}
              </Link>
              <span aria-hidden="true" className="mx-2 text-rule-strong">
                ·
              </span>
              <Link href={`/books?genreId=${book.genreId}`} className="underline-offset-4 hover:text-accent hover:underline">
                {book.genreName}
              </Link>
              {year && (
                <>
                  <span aria-hidden="true" className="mx-2 text-rule-strong">
                    ·
                  </span>
                  <span className="tnum">{year}</span>
                </>
              )}
            </p>
          </header>

          <Panel>
            <section aria-labelledby="availability-heading" className="px-4 py-4 sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
                <div className="min-w-0">
                  <h2 id="availability-heading" className="text-[0.8125rem] font-medium text-muted">
                    Availability
                  </h2>
                  <p className="mt-0.5 text-sm text-muted">
                    <span className="mr-1.5 text-xl font-semibold text-ink tnum">
                      {book.availableCopies} of {book.totalCopies}
                    </span>
                    {book.totalCopies === 1 ? "copy" : "copies"} on the shelf{out > 0 ? `, ${out} out` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <CopiesMeter available={book.availableCopies} total={book.totalCopies} className="max-w-[14rem]" />
                  <BookStatusBadge book={book} />
                </div>
              </div>
              {!canManage && (
                <div className="mt-4 border-t border-rule pt-4">
                  <Borrow book={book} />
                </div>
              )}
            </section>
          </Panel>

          {canManage ? (
            <>
              <StaffActions book={book} />
              {record}
              {about}
            </>
          ) : (
            <>
              {about}
              {record}
            </>
          )}
        </div>
      </div>
    </article>
  );
}

/** Label and value side by side, in two columns where there is room. */
function Facts({ rows }: { rows: Array<[label: string, value: React.ReactNode]> }) {
  return (
    <dl className="grid sm:grid-cols-2">
      {rows.map(([label, value], i) => (
        <div
          key={label}
          className={cn(
            "grid grid-cols-[6.5rem_minmax(0,1fr)] items-baseline gap-3 border-b border-rule px-4 py-2.5 text-sm sm:px-5",
            i === rows.length - 1 && "border-b-0",
            i === rows.length - 2 && rows.length % 2 === 0 && "sm:border-b-0",
            i % 2 === 0 && "sm:border-r",
          )}
        >
          <dt className="text-[0.8125rem] text-muted">{label}</dt>
          <dd className="min-w-0 text-ink wrap-anywhere tnum">{value}</dd>
        </div>
      ))}
    </dl>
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
    <Panel>
      <section aria-labelledby="staff-heading" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          <h2 id="staff-heading" className="text-[0.9375rem] font-semibold text-ink">
            Manage this book
          </h2>
          <p className="text-[0.8125rem] text-muted">
            {book.active ? "Members can find and borrow it." : "Hidden from members. Restore it to list it again."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={`/books/${book.id}/edit`} variant="secondary" size="sm">
            <Pencil className="size-4" /> Edit details
          </ButtonLink>
          {book.active ? (
            <Button variant="secondary" size="sm" onClick={() => setConfirm("deactivate")}>
              <ArchiveX className="size-4" /> Withdraw
            </Button>
          ) : (
            <Button variant="secondary" size="sm" loading={setActive.isPending} onClick={() => setActive.mutate(true)}>
              <ArchiveRestore className="size-4" /> Restore
            </Button>
          )}
          <Button variant="quiet-danger" size="sm" onClick={() => setConfirm("delete")}>
            <Trash2 className="size-4" /> Delete permanently
          </Button>
        </div>
      </section>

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
    </Panel>
  );
}
