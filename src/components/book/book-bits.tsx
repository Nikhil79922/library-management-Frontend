"use client";

import Link from "next/link";
import type { BookResponse } from "@/lib/api/types";
import { cn, formatPrice, formatYear } from "@/lib/utils";
import { Badge } from "@/components/ui/misc";
import { CoverSource } from "@/components/motion/cover-morph";
import { BookCover } from "./book-cover";

export function availabilityTone(b: Pick<BookResponse, "availableCopies" | "totalCopies" | "active">) {
  if (!b.active) return "neutral" as const;
  if (b.availableCopies === 0) return "danger" as const;
  if (b.availableCopies / b.totalCopies <= 0.25) return "warn" as const;
  return "ok" as const;
}

/** Lost and damaged copies come off the total, so a book can be left with none. */
const noneAvailable = (b: Pick<BookResponse, "totalCopies">) => (b.totalCopies === 0 ? "No copies left" : "All copies out");

export function AvailabilityLabel({ book }: { book: Pick<BookResponse, "availableCopies" | "totalCopies" | "active"> }) {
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

/** The same, in plain words: a grid of twenty coloured badges would shout over the covers. */
function AvailabilityText({ book }: { book: Pick<BookResponse, "availableCopies" | "totalCopies" | "active"> }) {
  if (!book.active) return <span className="text-muted">Withdrawn</span>;
  if (book.availableCopies === 0) return <span className="text-danger">{noneAvailable(book)}</span>;
  return (
    <span className={cn("tnum", availabilityTone(book) === "warn" ? "text-warn" : "text-ink-soft")}>
      {book.availableCopies} of {book.totalCopies} available
    </span>
  );
}

/** One square per copy (capped), filled when on the shelf. */
export function CopiesMeter({ available, total, className }: { available: number; total: number; className?: string }) {
  const cap = 24;
  const shown = Math.min(total, cap);
  const filled = total > cap ? Math.round((available / total) * cap) : available;
  return (
    <div className={cn("flex flex-wrap gap-1", className)} aria-hidden="true">
      {Array.from({ length: shown }, (_, i) => (
        <span
          key={i}
          className={cn("h-5 w-2 rounded-[1.5px]", i < filled ? "bg-accent" : "border border-rule-strong bg-transparent")}
        />
      ))}
    </div>
  );
}

/** `index` is the card's place in its grid, for a short stagger as the covers rise into view. */
export function BookCard({ book, priority, index = 0 }: { book: BookResponse; priority?: boolean; index?: number }) {
  return (
    <Link
      href={`/books/${book.id}`}
      className="group block animate-cover-in focus-visible:outline-offset-4"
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
      <div className="mt-4 space-y-1">
        <h3 className="font-display text-[1.375rem] leading-[1.15] text-ink line-clamp-2 wrap-break-word transition-colors group-hover:text-accent">
          {book.title}
        </h3>
        <p className="text-sm text-muted line-clamp-1 wrap-break-word">
          {book.author}
          {book.publishedDate ? `, ${formatYear(book.publishedDate)}` : ""}
        </p>
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 pt-1 text-sm">
          <AvailabilityText book={book} />
          <span className="text-muted tnum">{formatPrice(book.price)}</span>
        </div>
      </div>
    </Link>
  );
}

/**
 * Columns follow the grid's own width (container queries), not the viewport, so the catalogue's
 * filter column can never squeeze covers below roughly 130px.
 * "catalogue": 2 → 3 → 4 → 5 columns. "strip": 2 → 4, for short rows such as "Recently added".
 */
const GRID_COLS = {
  catalogue: "grid-cols-2 @md:grid-cols-3 @[44rem]:grid-cols-4 @[64rem]:grid-cols-5",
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
      <div className={cn("grid gap-x-4 gap-y-10 @md:gap-x-7 @md:gap-y-14", GRID_COLS[cols], className)}>{children}</div>
    </div>
  );
}

/**
 * Wraps BookRow so its columns can respond to the list's width. Each row is its own grid, so every
 * column has a fixed or fractional width (never auto) to keep the columns aligned from row to row.
 */
export function BookList({ children }: { children: React.ReactNode }) {
  return <div className="@container border-t border-rule">{children}</div>;
}

export function BookRow({ book, index = 0 }: { book: BookResponse; index?: number }) {
  return (
    <Link
      href={`/books/${book.id}`}
      style={{ animationDelay: `${Math.min(index, 10) * 30}ms` }}
      className="group grid animate-rise grid-cols-[3rem_minmax(0,1fr)] items-center gap-x-5 border-b border-rule py-4 @xl:grid-cols-[3rem_minmax(0,2fr)_minmax(0,1fr)_8rem] @2xl:grid-cols-[3rem_minmax(0,2fr)_minmax(0,1fr)_8.5rem_8rem]"
    >
      <CoverSource bookId={book.id} className={cn("w-12", !book.active && "opacity-60 saturate-50")}>
        <BookCover title={book.title} author={book.author} seed={`${book.title}|${book.isbn}`} coverImageUrl={book.coverImageUrl} />
      </CoverSource>
      <div className="min-w-0">
        <p className="font-display text-[1.375rem] leading-tight text-ink line-clamp-2 wrap-break-word transition-colors group-hover:text-accent">
          {book.title}
        </p>
        <p className="text-sm text-muted line-clamp-1 wrap-break-word">{book.author}</p>
        {/* On narrow lists availability sits under the author rather than stealing width from the title. */}
        <div className="mt-1.5 @xl:hidden">
          <AvailabilityLabel book={book} />
        </div>
      </div>
      <p className="hidden text-sm text-ink-soft line-clamp-1 @xl:block">{book.genreName}</p>
      <p className="hidden text-sm text-muted tnum @2xl:block">{book.isbn}</p>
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
          <div className="skeleton aspect-[2/3] w-full" />
          {/* Same heights as BookCard's text block so nothing jumps on load. Two title lines: most rows hold
              at least one wrapped title, and the tallest card sets the row height. */}
          <div className="mt-4 space-y-1">
            <div className="flex h-[3.1625rem] flex-col justify-around">
              <div className="skeleton h-4 w-4/5 rounded" />
              <div className="skeleton h-4 w-3/5 rounded" />
            </div>
            <div className="skeleton h-5 w-1/2 rounded" />
            <div className="flex h-6 items-center">
              <div className="skeleton h-4 w-24" />
            </div>
          </div>
        </div>
      ))}
    </BookGrid>
  );
}
