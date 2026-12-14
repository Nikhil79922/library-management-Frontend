"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { UseQueryResult } from "@tanstack/react-query";
import type { PageResponse } from "@/lib/api/types";
import { errorMessage } from "@/lib/api/client";
import { scrollToTopOf } from "@/lib/scroll";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { Pagination } from "@/components/ui/pagination";

/** Tabs that filter a list. The chosen one is underlined in the accent colour. */
export function FilterTabs<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
  className,
}: {
  /** Unique per page: keys the sliding underline. */
  id: string;
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string; count?: number }>;
  onChange: (value: T) => void;
  className?: string;
}) {
  const strip = useRef<HTMLDivElement>(null);
  /** On phones the tabs run off the edge: bring the chosen one to the middle. */
  const centre = (word: HTMLElement) => {
    const el = strip.current;
    if (el) el.scrollTo({ left: word.offsetLeft - (el.clientWidth - word.clientWidth) / 2 });
  };
  return (
    <motion.div
      ref={strip}
      layoutScroll
      role="group"
      aria-label={label}
      className={cn("scroll-strip relative -mx-4 flex gap-1 overflow-x-auto border-b border-rule px-4 sm:mx-0 sm:px-0", className)}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={(e) => {
            centre(e.currentTarget);
            onChange(o.value);
          }}
          className={cn(
            "relative inline-flex h-10 shrink-0 items-center gap-2 px-3 text-sm font-medium transition-colors duration-150",
            o.value === value ? "text-ink" : "text-muted hover:text-ink",
          )}
        >
          {o.label}
          {o.count !== undefined && (
            <span className={cn("rounded-full px-1.5 text-xs leading-5 tnum", o.value === value ? "bg-accent-soft text-accent" : "bg-sunk text-muted")}>{o.count}</span>
          )}
          {o.value === value && (
            <motion.span layoutId={`tabs-${id}`} className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-accent" transition={{ type: "spring", stiffness: 520, damping: 42 }} />
          )}
        </button>
      ))}
    </motion.div>
  );
}

/**
 * Loading, error, empty and paged states for any paged endpoint. Rows are hairline-separated list
 * items; each caller lays out its own columns.
 */
export function Listing<T extends { id: number }>({
  query,
  row,
  empty,
  noun,
  onPageChange,
  header,
  scope = "",
}: {
  query: UseQueryResult<PageResponse<T>>;
  row: (item: T) => React.ReactNode;
  empty: { title: string; description?: React.ReactNode; action?: React.ReactNode };
  noun: [string, string];
  onPageChange: (page: number) => void;
  /** Column headings, shown from md up. Give it the same grid classes as the rows. */
  header?: React.ReactNode;
  /** What the list is showing (a tab, a filter). A new scope is a new list; within one, a row that goes closes up after itself. */
  scope?: string;
}) {
  const top = useRef<HTMLDivElement>(null);
  // The last answer stays up while the next one loads, so the new scope only counts once its rows are here.
  const [shown, setShown] = useState(scope);
  if (shown !== scope && !query.isPlaceholderData) setShown(scope);

  if (query.isPending) {
    return (
      <div role="status" aria-label="Loading" className="divide-y divide-rule">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="py-6">
            <div className="skeleton h-7 w-2/5" />
            <div className="skeleton mt-3 h-4 w-1/4" />
          </div>
        ))}
      </div>
    );
  }
  if (query.isError) {
    return (
      <EmptyState
        className="mt-8"
        title="This list couldn’t load"
        description={errorMessage(query.error)}
        action={
          <Button variant="secondary" onClick={() => void query.refetch()}>
            Try again
          </Button>
        }
      />
    );
  }
  const data = query.data;
  if (data.totalElements === 0) return <EmptyState className="mt-8 animate-rise" {...empty} />;

  return (
    <div ref={top} className={cn("transition-opacity duration-300", query.isPlaceholderData && "opacity-50")}>
      {header && <div className="eyebrow hidden border-b border-rule py-2.5 md:block">{header}</div>}
      <ul key={`${shown}:${data.page}`} className="divide-y divide-rule border-b border-rule">
        <AnimatePresence initial={false}>
          {data.content.map((item, i) => (
            <motion.li key={item.id} exit={{ opacity: 0, height: 0, overflow: "hidden" }} transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}>
              <div className="animate-rise" style={{ animationDelay: `${Math.min(i, 10) * 35}ms` }}>
                {row(item)}
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <Pagination
        page={data.page}
        totalPages={data.totalPages}
        totalElements={data.totalElements}
        size={data.size}
        noun={noun}
        onPageChange={(page) => {
          onPageChange(page);
          scrollToTopOf(top.current);
        }}
      />
    </div>
  );
}
