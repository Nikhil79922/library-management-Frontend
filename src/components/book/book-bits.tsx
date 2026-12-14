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

/** The same, in plain words: a grid of twenty coloured badges would shout over the covers. */
function AvailabilityText({ book }: { book: Stock }) {
  if (!book.active) return <span className="text-muted">Withdrawn</span>;
  if (book.availableCopies === 0) return <span className="text-danger">{noneAvailable(book)}</span>;
  return (
    <span className={cn("tnum", availabilityTone(book) === "warn" ? "text-warn" : "text-ink-soft")}>
      {book.availableCopies} of {book.totalCopies} available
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
  return (
    <Link
      href={`/books/${book.id}`}
      className="group block animate-cover-in rounded-md focus-visible:outline-offset-4"
      style={calm ? undefined : { animationDelay: `${Math.min(index, 9) * 45}ms` }}
    >
      <CoverSource bookId={book.id} className={cn("relative", !book.active && "opacity-60 saturate-50")}>
        <BookCover
          title={book.title}
          author={book.author}
          genre={book.genreName}
          seed={`${book.title}|${book.isbn}`}
          coverImageUrl={book.coverImageUrl}
          interactive={!calm}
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
}

/**
 * Columns follow the grid's own width (container queries), not the viewport, so a filter column
 * beside the grid can never squeeze covers below roughly 130px.
 * "catalogue": 2 → 3 → 4 → 5 columns. "shelf": up to 6, for the catalogue page itself.
 * "strip": 2 → 4, for short rows such as "Recently added".
 */
const GRID_COLS = {
  catalogue: "grid-cols-2 @md:grid-cols-3 @[44rem]:grid-cols-4 @[64rem]:grid-cols-5",
  shelf: "grid-cols-2 @md:grid-cols-3 @[40rem]:grid-cols-4 @[54rem]:grid-cols-5 @[68rem]:grid-cols-6",
  strip: "grid-cols-2 @md:grid-cols-4",
} as const;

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
      <div className={cn("grid gap-x-4 gap-y-8 @md:gap-x-6 @md:gap-y-10", GRID_COLS[cols], className)}>{children}</div>
    </div>
  );
}

/**
 * Wraps BookRow so its columns can respond to the list's width. Each row is its own grid, so every
 * column has a fixed or fractional width (never auto) to keep the columns aligned from row to row.
 */
export function BookList({ children }: { children: React.ReactNode }) {
  return <div className="@container overflow-hidden rounded-lg border border-rule bg-surface shadow-card">{children}</div>;
}

export function BookRow({ book, index = 0 }: { book: BookResponse; index?: number }) {
  const calm = useCalm();
  return (
    <Link
      href={`/books/${book.id}`}
      style={calm ? undefined : { animationDelay: `${Math.min(index, 10) * 30}ms` }}
      className="group grid animate-rise grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-x-4 border-b border-rule px-4 py-3 transition-colors last:border-b-0 hover:bg-sunk/50 sm:px-5 @xl:grid-cols-[2.5rem_minmax(0,2fr)_minmax(0,1fr)_9rem] @2xl:grid-cols-[2.5rem_minmax(0,2fr)_minmax(0,1fr)_8.5rem_9rem]"
    >
      <CoverSource bookId={book.id} className={cn("w-10", !book.active && "opacity-60 saturate-50")}>
        <BookCover title={book.title} author={book.author} seed={`${book.title}|${book.isbn}`} coverImageUrl={book.coverImageUrl} />
      </CoverSource>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-ink line-clamp-2 wrap-break-word transition-colors group-hover:text-accent">{book.title}</p>
        <p className="text-[0.8125rem] text-muted line-clamp-1 wrap-break-word">{book.author}</p>
        {/* On narrow lists availability sits under the author rather than stealing width from the title. */}
        <div className="mt-1.5 @xl:hidden">
          <AvailabilityLabel book={book} />
        </div>
      </div>
      <p className="hidden text-sm text-ink-soft line-clamp-1 @xl:block">{book.genreName}</p>
      <p className="hidden font-mono text-[0.8125rem] text-muted tnum @2xl:block">{book.isbn}</p>
      <div className="hidden justify-self-end @xl:block">
        <AvailabilityLabel book={book} />
      </div>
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
  return (
    <BookGrid cols={cols} className={className}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>
          <div className="skeleton aspect-[2/3] w-full rounded-[2px_4px_4px_2px]" />
          {/* Same heights as BookCard's text block so nothing jumps on load: two title lines (most rows
              hold at least one wrapped title, and the tallest card sets the row height), author, availability. */}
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
        </div>
      ))}
    </BookGrid>
  );
}
