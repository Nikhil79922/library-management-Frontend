"use client";

import Link from "next/link";
import type { BookResponse } from "@/lib/api/types";
import { cn, formatPrice, formatYear } from "@/lib/utils";
import { Badge } from "@/components/ui/misc";
import { CoverSource } from "@/components/motion/cover-morph";
import { useCalm } from "@/components/shell/calm";
import { BookCover } from "./book-cover";

type Stock = Pick<BookResponse, "availableCopies" | "totalCopies" | "active">;

export function availabilityTone(b: Stock) {
  if (!b.active) return "neutral" as const;
  if (b.availableCopies === 0) return "danger" as const;
  if (b.availableCopies / b.totalCopies <= 0.25) return "warn" as const;
  return "ok" as const;
}

/** Lost and damaged copies come off the total, so a book can be left with none. */
const noneAvailable = (b: Pick<BookResponse, "totalCopies">) => (b.totalCopies === 0 ? "No copies left" : "All copies out");

export function AvailabilityLabel({ book }: { book: Stock }) {
  if (!book.active) return <Badge tone="neutral">Withdrawn</Badge>;
  if (book.availableCopies === 0) return <Badge tone="danger">{noneAvailable(book)}</Badge>;
  return (
    <Badge tone={availabilityTone(book)}>
      <span className="tnum">
        {book.availableCopies} of {book.totalCopies}
      </span>{" "}
      available
    </Badge>
  );
}

/** The state of a book in one word or two, for a status column. */
export function BookStatusBadge({ book }: { book: Stock }) {
  if (!book.active) return <Badge tone="neutral">Withdrawn</Badge>;
  if (book.availableCopies === 0) return <Badge tone="danger">{noneAvailable(book)}</Badge>;
  if (availabilityTone(book) === "warn") return <Badge tone="warn">Low stock</Badge>;
  return <Badge tone="ok">Available</Badge>;
}

/** The same, in plain words: a grid of twenty coloured badges would shout over the covers. Staff cover grid. */
function AvailabilityText({ book }: { book: Stock }) {
  if (!book.active) return <span className="text-muted">Withdrawn</span>;
  if (book.availableCopies === 0) return <span className="text-danger">{noneAvailable(book)}</span>;
  return (
    <span className={cn("tnum", availabilityTone(book) === "warn" ? "text-warn" : "text-ink-soft")}>
      {book.availableCopies} of {book.totalCopies} available
    </span>
  );
}

const dotTone = { ok: "bg-ok", warn: "bg-warn", danger: "bg-danger", neutral: "bg-muted" } as const;
const textTone = { ok: "text-ink-soft", warn: "text-warn", danger: "text-danger", neutral: "text-muted" } as const;

/** "3 of 5 on the shelf", "All copies out": where a book stands, in the reader's words. */
export function shelfWords(book: Stock) {
  if (!book.active) return "Withdrawn";
  if (book.availableCopies === 0) return noneAvailable(book);
  return `${book.availableCopies} of ${book.totalCopies} on the shelf`;
}

/** Shelf status for members: a small coloured dot and plain words, readable at a glance under a cover. */
export function ShelfStatus({ book, className }: { book: Stock; className?: string }) {
  const tone = availabilityTone(book);
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2 tnum", textTone[tone], className)}>
      <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", dotTone[tone])} />
      <span className="truncate">{shelfWords(book)}</span>
    </span>
  );
}

/** One bar per copy (capped), filled when on the shelf. */
export function CopiesMeter({ available, total, className }: { available: number; total: number; className?: string }) {
  const cap = 24;
  const shown = Math.min(total, cap);
  const filled = total > cap ? Math.round((available / total) * cap) : available;
  return (
    <div className={cn("flex flex-wrap gap-1", className)} aria-hidden="true">
      {Array.from({ length: shown }, (_, i) => (
        <span key={i} className={cn("h-4 w-1.5 rounded-sm", i < filled ? "bg-accent" : "bg-rule-strong/70")} />
      ))}
    </div>
  );
}

/** `index` is the card's place in its grid, for a short stagger as the covers rise into view (member side only). */
export function BookCard({ book, priority, index = 0 }: { book: BookResponse; priority?: boolean; index?: number }) {
  const calm = useCalm();

  // Staff: the console's cover grid, unchanged.
  if (calm)
    return (
      <Link href={`/books/${book.id}`} className="group block animate-cover-in rounded-md focus-visible:outline-offset-4">
        <CoverSource bookId={book.id} className={cn("relative", !book.active && "opacity-60 saturate-50")}>
          <BookCover
            title={book.title}
            author={book.author}
            genre={book.genreName}
            seed={`${book.title}|${book.isbn}`}
            coverImageUrl={book.coverImageUrl}
            priority={priority}
          />
        </CoverSource>
        <div className="mt-3">
          <h3 className="text-sm font-semibold leading-5 text-ink line-clamp-2 wrap-break-word transition-colors group-hover:text-accent">
            {book.title}
          </h3>
          <p className="mt-0.5 text-[0.8125rem] leading-5 text-muted line-clamp-1 wrap-break-word">
            {book.author}
            {book.publishedDate ? `, ${formatYear(book.publishedDate)}` : ""}
          </p>
          <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2 text-[0.8125rem] leading-5">
            <AvailabilityText book={book} />
            <span className="text-muted tnum">{formatPrice(book.price)}</span>
          </div>
        </div>
      </Link>
    );

  // Members: the cover carries the colour; under it the title in Literata, the author, and the shelf.
  return (
    <Link
      href={`/books/${book.id}`}
      className="group block animate-cover-in rounded-lg focus-visible:outline-offset-[6px]"
      style={{ animationDelay: `${Math.min(index, 9) * 45}ms` }}
    >
      <CoverSource bookId={book.id} className={cn("relative", !book.active && "opacity-60 saturate-50")}>
        <BookCover
          title={book.title}
          author={book.author}
          genre={book.genreName}
          seed={`${book.title}|${book.isbn}`}
          coverImageUrl={book.coverImageUrl}
          interactive
          priority={priority}
        />
      </CoverSource>
      <div className="mt-3.5">
        <h3 className="font-heading text-[0.9375rem] font-semibold leading-[1.35] tracking-[-0.005em] text-ink line-clamp-2 wrap-break-word transition-colors group-hover:text-accent sm:text-base">
          {book.title}
        </h3>
        <p className="mt-1 text-[0.8125rem] leading-5 text-muted line-clamp-1 wrap-break-word">{book.author}</p>
        <ShelfStatus book={book} className="mt-1.5 max-w-full text-[0.8125rem] leading-5" />
      </div>
    </Link>
  );
}

/**
 * Columns follow the grid's own width (container queries), not the viewport, so a filter column
 * beside the grid can never squeeze covers below roughly 130px.
 * "catalogue": 2 → 3 → 4 → 5 columns. "shelf": up to 6, for the staff catalogue's cover grid.
 * "browse": the members' catalogue, at most five across so every cover stays generous.
 * "strip": 2 → 4, for short rows such as "Recently added".
 * "related": two rows of two on a phone, then one row of three, four or six; anything past that
 * is left out, so it never trails a half-empty row (for "More in Fiction" under a book).
 */
const GRID_COLS = {
  catalogue: "grid-cols-2 @md:grid-cols-3 @[44rem]:grid-cols-4 @[64rem]:grid-cols-5",
  shelf: "grid-cols-2 @md:grid-cols-3 @[40rem]:grid-cols-4 @[54rem]:grid-cols-5 @[68rem]:grid-cols-6",
  browse: "grid-cols-2 @lg:grid-cols-3 @[42rem]:grid-cols-4 @[60rem]:grid-cols-5",
  strip: "grid-cols-2 @md:grid-cols-4",
  related:
    "grid-cols-2 @lg:grid-cols-3 @xl:grid-cols-4 @[52rem]:grid-cols-6 @lg:@max-xl:[&>:nth-child(n+4)]:hidden @max-[52rem]:[&>:nth-child(n+5)]:hidden",
} as const;

const GRID_GAPS: Record<keyof typeof GRID_COLS, string> = {
  catalogue: "gap-x-4 gap-y-8 @md:gap-x-6 @md:gap-y-10",
  shelf: "gap-x-4 gap-y-8 @md:gap-x-6 @md:gap-y-10",
  browse: "gap-x-4 gap-y-9 @md:gap-x-6 @md:gap-y-11 @[60rem]:gap-x-8 @[60rem]:gap-y-12",
  strip: "gap-x-4 gap-y-8 @md:gap-x-6 @md:gap-y-10",
  related: "gap-x-4 gap-y-8 @md:gap-x-5 @[52rem]:gap-x-6",
};

export function BookGrid({
  children,
  cols = "catalogue",
  className,
}: {
  children: React.ReactNode;
  cols?: keyof typeof GRID_COLS;
  className?: string;
}) {
  return (
    <div className="@container">
      <div className={cn("grid", GRID_GAPS[cols], GRID_COLS[cols], className)}>{children}</div>
    </div>
  );
}

/**
 * Wraps BookRow so its columns can respond to the list's width. Each row is its own grid, so every
 * column has a fixed or fractional width (never auto) to keep the columns aligned from row to row.
 */
export function BookList({ children }: { children: React.ReactNode }) {
  return <div className="@container overflow-hidden rounded-xl border border-rule bg-surface shadow-card">{children}</div>;
}

/** A book in the members' list view: cover, title and author, genre, year, and the shelf. */
export function BookRow({ book, index = 0 }: { book: BookResponse; index?: number }) {
  const year = formatYear(book.publishedDate);
  return (
    <Link
      href={`/books/${book.id}`}
      style={{ animationDelay: `${Math.min(index, 10) * 30}ms` }}
      className="group grid animate-rise grid-cols-[3rem_minmax(0,1fr)] items-center gap-x-4 border-b border-rule px-4 py-3.5 transition-colors last:border-b-0 hover:bg-sunk/50 focus-visible:-outline-offset-2 sm:px-5 @xl:grid-cols-[3rem_minmax(0,2fr)_minmax(0,1fr)_10.5rem] @2xl:grid-cols-[3rem_minmax(0,2fr)_minmax(0,1fr)_4rem_10.5rem] @2xl:gap-x-6"
    >
      <CoverSource bookId={book.id} className={cn("w-12", !book.active && "opacity-60 saturate-50")}>
        <BookCover title={book.title} author={book.author} seed={`${book.title}|${book.isbn}`} coverImageUrl={book.coverImageUrl} />
      </CoverSource>
      <div className="min-w-0">
        <p className="font-heading text-[0.9375rem] font-semibold leading-snug text-ink line-clamp-2 wrap-break-word transition-colors group-hover:text-accent sm:text-base">
          {book.title}
        </p>
        <p className="mt-0.5 text-[0.8125rem] text-muted line-clamp-1 wrap-break-word">{book.author}</p>
        {/* On narrow lists the shelf sits under the author rather than stealing width from the title. */}
        <ShelfStatus book={book} className="mt-1.5 max-w-full text-[0.8125rem] @xl:hidden" />
      </div>
      <p className="hidden text-sm text-ink-soft line-clamp-1 @xl:block">{book.genreName}</p>
      <p className="hidden text-sm text-muted tnum @2xl:block">{year}</p>
      <ShelfStatus book={book} className="hidden max-w-full justify-self-end text-[0.8125rem] @xl:inline-flex" />
    </Link>
  );
}

export function BookGridSkeleton({
  count = 10,
  cols,
  className,
}: {
  count?: number;
  cols?: keyof typeof GRID_COLS;
  className?: string;
}) {
  const calm = useCalm();
  return (
    <BookGrid cols={cols} className={className}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>
          <div className="skeleton aspect-[2/3] w-full rounded-[2px_4px_4px_2px]" />
          {/* Same heights as BookCard's text block so nothing jumps on load: two title lines (most rows
              hold at least one wrapped title, and the tallest card sets the row height), author, availability. */}
          {calm ? (
            <div className="mt-3">
              <div className="flex h-10 flex-col justify-around">
                <div className="skeleton h-3.5 w-4/5 rounded" />
                <div className="skeleton h-3.5 w-3/5 rounded" />
              </div>
              <div className="mt-0.5 flex h-5 items-center">
                <div className="skeleton h-3 w-1/2 rounded" />
              </div>
              <div className="mt-1 flex h-5 items-center">
                <div className="skeleton h-3 w-24 rounded" />
              </div>
            </div>
          ) : (
            <div className="mt-3.5">
              <div className="flex h-10 flex-col justify-around sm:h-[2.7rem]">
                <div className="skeleton h-3.5 w-4/5 rounded" />
                <div className="skeleton h-3.5 w-3/5 rounded" />
              </div>
              <div className="mt-1 flex h-5 items-center">
                <div className="skeleton h-3 w-1/2 rounded" />
              </div>
              <div className="mt-1.5 flex h-5 items-center">
                <div className="skeleton h-3 w-28 rounded" />
              </div>
            </div>
          )}
        </div>
      ))}
    </BookGrid>
  );
}
