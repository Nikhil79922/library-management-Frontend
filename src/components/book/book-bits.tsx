"use client";

import Link from "next/link";
import type { BookResponse } from "@/lib/api/types";
import { cn, formatPrice, formatYear } from "@/lib/utils";
import { Badge } from "@/components/ui/misc";
import { BookCover } from "./book-cover";

export function availabilityTone(b: Pick<BookResponse, "availableCopies" | "totalCopies" | "active">) {
  if (!b.active) return "neutral" as const;
  if (b.availableCopies === 0) return "danger" as const;
  if (b.availableCopies / b.totalCopies <= 0.25) return "brass" as const;
  return "green" as const;
}

export function AvailabilityLabel({ book }: { book: Pick<BookResponse, "availableCopies" | "totalCopies" | "active"> }) {
  if (!book.active) return <Badge tone="neutral">Withdrawn</Badge>;
  if (book.availableCopies === 0) return <Badge tone="danger">All copies out</Badge>;
  return (
    <Badge tone={availabilityTone(book)}>
      <span className="tnum">
        {book.availableCopies} of {book.totalCopies}
      </span>{" "}
      available
    </Badge>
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
          className={cn("h-5 w-2 rounded-[1.5px]", i < filled ? "bg-green" : "border border-rule-strong bg-transparent")}
        />
      ))}
    </div>
  );
}

export function BookCard({ book, priority }: { book: BookResponse; priority?: boolean }) {
  return (
    <Link href={`/books/${book.id}`} className="group block rounded-md focus-visible:outline-offset-4">
      <div className={cn("relative", !book.active && "opacity-60 saturate-50")}>
        <BookCover
          title={book.title}
          author={book.author}
          genre={book.genreName}
          seed={`${book.title}|${book.isbn}`}
          coverImageUrl={book.coverImageUrl}
          interactive
          priority={priority}
        />
      </div>
      <div className="mt-3 space-y-1">
        <h3 className="font-display text-[1.0625rem] leading-snug text-ink line-clamp-2 wrap-break-word group-hover:text-green">
          {book.title}
        </h3>
        <p className="text-sm text-muted line-clamp-1 wrap-break-word">
          {book.author}
          {book.publishedDate ? `, ${formatYear(book.publishedDate)}` : ""}
        </p>
        {/* Narrow two-up cards drop the price under the badge instead of squeezing it. */}
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-1">
          <AvailabilityLabel book={book} />
          <span className="text-xs text-muted tnum">{formatPrice(book.price)}</span>
        </div>
      </div>
    </Link>
  );
}

/**
 * Columns follow the grid's own width (container queries), not the viewport, so the app sidebar and
 * the catalogue's filter column can never squeeze covers below roughly 130px.
 * "catalogue": 2 → 3 → 4 → 5 columns. "strip": 2 → 4, for short rows such as "Recently added".
 */
const GRID_COLS = {
  catalogue: "grid-cols-2 @md:grid-cols-3 @[38rem]:grid-cols-4 @[50rem]:grid-cols-5",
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
      <div className={cn("grid gap-x-4 gap-y-8 @md:gap-x-5 @md:gap-y-10", GRID_COLS[cols], className)}>{children}</div>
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

export function BookRow({ book }: { book: BookResponse }) {
  return (
    <Link
      href={`/books/${book.id}`}
      className="group grid grid-cols-[3rem_minmax(0,1fr)] items-center gap-x-4 border-b border-rule px-2 py-3 transition-colors hover:bg-surface @xl:grid-cols-[3rem_minmax(0,2fr)_minmax(0,1fr)_8rem] @2xl:grid-cols-[3rem_minmax(0,2fr)_minmax(0,1fr)_8.5rem_8rem]"
    >
      <div className={cn("w-12", !book.active && "opacity-60 saturate-50")}>
        <BookCover title={book.title} author={book.author} seed={`${book.title}|${book.isbn}`} coverImageUrl={book.coverImageUrl} />
      </div>
      <div className="min-w-0">
        <p className="font-display text-[1.0625rem] leading-snug text-ink line-clamp-2 wrap-break-word group-hover:text-green @xl:line-clamp-1">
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
          <div className="skeleton aspect-[2/3] w-full rounded-[3px_6px_6px_3px]" />
          {/* Same heights as BookCard's text block so nothing jumps on load. Two title lines: most rows hold
              at least one wrapped title, and the tallest card sets the row height. */}
          <div className="mt-3 space-y-1">
            <div className="flex h-[2.922rem] flex-col justify-around">
              <div className="skeleton h-4 w-4/5 rounded" />
              <div className="skeleton h-4 w-3/5 rounded" />
            </div>
            <div className="skeleton h-5 w-1/2 rounded" />
            <div className="flex h-[1.875rem] items-center">
              <div className="skeleton h-5 w-20 rounded-full" />
            </div>
          </div>
        </div>
      ))}
    </BookGrid>
  );
}
