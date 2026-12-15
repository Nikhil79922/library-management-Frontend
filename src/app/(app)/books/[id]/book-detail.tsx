"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArchiveRestore, ArchiveX, ChevronLeft, Pencil, Trash2 } from "lucide-react";
import { booksApi } from "@/lib/api/endpoints";
import { ApiError, errorMessage } from "@/lib/api/client";
import type { BookResponse } from "@/lib/api/types";
import { queryKeys, useBook } from "@/lib/hooks";
import { useSession } from "@/lib/auth/use-session";
import { bindingFor } from "@/lib/cover";
import { cn, formatDate, formatNumber, formatPrice, formatYear } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Badge, EmptyState, Panel, PanelHeader } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/spinner";
import { BookCover, BookObject } from "@/components/book/book-cover";
import { BookCard, BookGrid, BookStatusBadge, CopiesMeter, availabilityTone, shelfWords } from "@/components/book/book-bits";
import { CoverTarget } from "@/components/motion/cover-morph";
import { useCalm } from "@/components/shell/calm";
import { Borrow } from "@/components/member/borrow";
import { Section, TextLink } from "@/components/member/section";

/** Small back link; on touch screens padding (offset by margins) gives it a 44px tap area. */
export const backLink =
  "mb-5 inline-flex max-w-full items-center gap-1 text-sm text-muted transition-colors hover:text-ink pointer-coarse:-mt-3 pointer-coarse:mb-2 pointer-coarse:py-3";

export function useBookId() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** Members: the cover's stand on the left, everything about the book on the right. */
const memberGrid =
  "grid gap-y-8 md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] md:gap-x-10 lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)] lg:gap-x-14 xl:grid-cols-[minmax(0,23rem)_minmax(0,1fr)] xl:gap-x-20";

const detailGrid = "grid gap-y-6 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-x-8 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-x-10 xl:grid-cols-[18rem_minmax(0,1fr)]";

export function BookDetailSkeleton() {
  const calm = useCalm();
  if (!calm)
    return (
      <div className={cn(memberGrid, "pt-10")}>
        <Skeleton className="aspect-[4/5] w-full rounded-2xl" />
        <div className="min-w-0 space-y-8">
          <div className="space-y-4">
            <Skeleton className="h-10 w-4/5 rounded-md" />
            <Skeleton className="h-6 w-2/5 rounded-md" />
          </div>
          <Skeleton className="h-44 w-full rounded-xl" />
          <div className="space-y-3">
            <Skeleton className="h-4 w-full rounded" />
            <Skeleton className="h-4 w-11/12 rounded" />
            <Skeleton className="h-4 w-3/4 rounded" />
          </div>
        </div>
      </div>
    );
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
  return canManage ? <StaffBookView book={book} /> : <MemberBookView book={book} />;
}

/** The staff console's record of a book. */
function StaffBookView({ book }: { book: BookResponse }) {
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

/* ---------------- Members ---------------- */

const dot = { ok: "bg-ok", warn: "bg-warn", danger: "bg-danger", neutral: "bg-muted" } as const;
const published = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** "31 Dec 2002", day first as dates are read in India. */
function publishedOn(value: string | null | undefined) {
  const m = value ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
  return m ? published.format(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : "—";
}

/**
 * A member's page for one book. A band in the book's own cloth colour runs the width of the screen
 * under the header: the book stands in it, turned a little so its spine shows, beside its title in large
 * Literata and the one thing to do here, borrowing. The reading and the record follow on the plain page.
 */
function MemberBookView({ book }: { book: BookResponse }) {
  const seed = `${book.title}|${book.isbn}`;
  // A supplied cover image has its own colours; a generated binding lends the band its cloth.
  const cloth = book.coverImageUrl ? "var(--surface-sunk)" : bindingFor(seed).cloth;
  const year = formatYear(book.publishedDate);
  const tone = availabilityTone(book);
  const out = book.totalCopies - book.availableCopies;
  const standing = !book.active
    ? "Members can no longer borrow it."
    : book.totalCopies === 0
      ? "There are no copies to lend at the moment."
      : book.availableCopies === 0
        ? book.totalCopies === 1
          ? "The only copy is out on loan."
          : `All ${book.totalCopies} copies are out on loan.`
        : out > 0
          ? `${out} out on loan`
          : "Every copy is in";

  return (
    <article>
      {/*
        Edge to edge without widening the page: the band's colour is painted past its sides by a box-shadow
        (which never adds scroll width), clipped to the band's own height. It starts flush under the header.
      */}
      <div
        className="relative -mt-7 bg-(--band) pb-12 pt-4 [--band:color-mix(in_oklab,var(--cloth)_17%,var(--paper))] [box-shadow:0_0_0_50vw_var(--band)] [clip-path:inset(0_-50vw)] sm:-mt-10 sm:pb-16 sm:pt-6 short:-mt-5 dark:[--band:color-mix(in_oklab,var(--cloth)_32%,var(--paper))] lg:pb-20"
        style={{ "--cloth": cloth } as React.CSSProperties}
      >
        <Link href="/books" className={backLink}>
          <ChevronLeft className="size-4" /> Catalogue
        </Link>

        <div className="grid items-center gap-y-10 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:gap-x-12 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] lg:gap-x-16 xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] xl:gap-x-24">
          <div className="mx-auto w-44 pt-2 sm:w-52 md:w-full md:pt-0">
            <CoverTarget bookId={book.id}>
              <BookObject
                title={book.title}
                author={book.author}
                genre={book.genreName}
                seed={seed}
                coverImageUrl={book.coverImageUrl}
                priority
                className={book.active ? undefined : "saturate-50"}
              />
            </CoverTarget>
          </div>

          <div className="min-w-0">
            <header className="animate-rise [animation-duration:450ms]">
              {!book.active && (
                <Badge tone="neutral" className="mb-4">
                  Withdrawn from the catalogue
                </Badge>
              )}
              <h1 className="font-heading text-[2.125rem] font-semibold leading-[1.08] tracking-[-0.025em] text-ink text-balance wrap-break-word sm:text-[2.75rem] lg:text-[3.25rem] xl:text-[3.5rem]">
                {book.title}
              </h1>
              <p className="mt-3 text-lg text-ink-soft wrap-break-word sm:mt-4 sm:text-xl">
                by{" "}
                <Link href={`/books?author=${encodeURIComponent(book.author)}`} className="font-medium text-ink underline-offset-4 transition-colors hover:text-accent hover:underline">
                  {book.author}
                </Link>
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-ink-soft">
                <Link
                  href={`/books?genreId=${book.genreId}`}
                  className="relative inline-flex h-8 items-center rounded-full border border-ink/15 bg-surface/70 px-3.5 text-[0.8125rem] font-medium text-ink transition-colors hover:border-accent hover:text-accent pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-1.5 dark:border-white/15"
                >
                  {book.genreName}
                </Link>
                {year && <span className="tnum">Published {year}</span>}
                {book.pages > 0 && <span className="tnum">{formatNumber(book.pages)} pages</span>}
              </div>
            </header>

            <section aria-labelledby="availability-heading" className="mt-8 max-w-2xl rounded-xl border border-rule bg-surface shadow-pop sm:mt-10">
              <h2 id="availability-heading" className="sr-only">
                Availability
              </h2>
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 pb-4 pt-5 sm:px-6">
                <div className="min-w-0">
                  <p className="flex items-center gap-2.5">
                    <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", dot[tone])} />
                    <span className={cn("font-heading text-xl font-semibold leading-tight tracking-[-0.01em] tnum", tone === "danger" ? "text-danger" : "text-ink")}>
                      {shelfWords(book)}
                    </span>
                  </p>
                  <p className="mt-1 pl-5 text-sm text-muted">{standing}</p>
                </div>
                {book.active && book.totalCopies > 0 && <CopiesMeter available={book.availableCopies} total={book.totalCopies} className="max-w-[14rem]" />}
              </div>
              <div className="border-t border-rule px-5 py-5 sm:px-6">
                <Borrow book={book} />
              </div>
            </section>
          </div>
        </div>
      </div>

      <div className="mt-12 grid gap-x-16 gap-y-12 sm:mt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] xl:gap-x-24">
        <section aria-labelledby="about-heading" className="min-w-0">
          <h2 id="about-heading" className="font-heading text-[1.375rem] font-semibold tracking-[-0.01em] text-ink sm:text-2xl">
            About this book
          </h2>
          {book.description ? (
            <p className="mt-5 max-w-[62ch] whitespace-pre-line font-heading text-[1.0625rem] font-normal leading-[1.75] text-ink-soft wrap-break-word sm:text-[1.1875rem] sm:leading-[1.8]">
              {book.description}
            </p>
          ) : (
            <p className="mt-5 text-[0.9375rem] text-muted">The library hasn&rsquo;t added a description for this book.</p>
          )}
        </section>

        <section aria-labelledby="record-heading" className="min-w-0">
          <h2 id="record-heading" className="font-heading text-[1.375rem] font-semibold tracking-[-0.01em] text-ink sm:text-2xl">
            Catalogue record
          </h2>
          <dl className="mt-5 border-t border-rule">
            {(
              [
                ["Author", book.author],
                ["Genre", book.genreName],
                ["Publisher", book.publisher || "—"],
                ["Published", publishedOn(book.publishedDate)],
                ["Language", book.language],
                ["Pages", formatNumber(book.pages)],
                ["ISBN", book.isbn],
                ["Copies", inLibrary(book.totalCopies)],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-6 border-b border-rule py-3">
                <dt className="shrink-0 text-sm text-muted">{label}</dt>
                <dd className="min-w-0 text-right text-[0.9375rem] text-ink wrap-anywhere tnum">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <MoreInGenre book={book} />
    </article>
  );
}

const inLibrary = (n: number) => `${formatNumber(n)} in the library`;

/** A few more books from the same genre, for the reader who came for this one and might want another. */
function MoreInGenre({ book }: { book: BookResponse }) {
  // The same query the catalogue runs for this genre, so "See all" opens straight from the cache.
  const params = { genreId: book.genreId, active: true, page: 0, size: 20, sort: "title,asc" };
  const more = useQuery({
    queryKey: queryKeys.bookSearch(params),
    queryFn: ({ signal }) => booksApi.search(params, signal),
    select: (p) => p.content.filter((b) => b.id !== book.id).slice(0, 6),
  });
  if (!more.data?.length) return null;
  return (
    <Section
      id="more-heading"
      title={`More in ${book.genreName}`}
      aside={<TextLink href={`/books?genreId=${book.genreId}`}>See all</TextLink>}
      className="mt-16 border-t border-rule pt-10 sm:mt-20"
    >
      <BookGrid cols="related">
        {more.data.map((b, i) => (
          <BookCard key={b.id} book={b} index={i} />
        ))}
      </BookGrid>
    </Section>
  );
}
