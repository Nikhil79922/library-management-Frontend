"use client";

import { motion } from "motion/react";
import type { UseQueryResult } from "@tanstack/react-query";
import type { PageResponse } from "@/lib/api/types";
import { errorMessage } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { Pagination } from "@/components/ui/pagination";

/** A row of filter words with a gold underline that slides to the chosen one. */
export function FilterTabs<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
}: {
  /** Unique per page: keys the sliding underline. */
  id: string;
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="-mx-4 flex gap-7 overflow-x-auto border-b border-rule px-4 sm:mx-0 sm:px-0">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn("caps relative h-12 shrink-0 transition-colors", o.value === value ? "text-ink" : "text-muted hover:text-ink")}
        >
          {o.label}
          {o.value === value && (
            <motion.span layoutId={`tabs-${id}`} className="absolute inset-x-0 bottom-0 h-px bg-accent" transition={{ type: "spring", stiffness: 420, damping: 38 }} />
          )}
        </button>
      ))}
    </div>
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
}: {
  query: UseQueryResult<PageResponse<T>>;
  row: (item: T) => React.ReactNode;
  empty: { title: string; description?: React.ReactNode; action?: React.ReactNode };
  noun: [string, string];
  onPageChange: (page: number) => void;
  /** Column headings, shown from md up. Give it the same grid classes as the rows. */
  header?: React.ReactNode;
}) {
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
  if (data.totalElements === 0) return <EmptyState className="mt-8" {...empty} />;

  return (
    <div className={cn("transition-opacity duration-300", query.isPlaceholderData && "opacity-50")}>
      {header && <div className="caps hidden border-b border-rule py-3 text-muted md:block">{header}</div>}
      <ul className="divide-y divide-rule border-b border-rule">
        {data.content.map((item, i) => (
          <li key={item.id} className="animate-rise" style={{ animationDelay: `${Math.min(i, 10) * 35}ms` }}>
            {row(item)}
          </li>
        ))}
      </ul>
      <Pagination
        page={data.page}
        totalPages={data.totalPages}
        totalElements={data.totalElements}
        size={data.size}
        noun={noun}
        onPageChange={onPageChange}
      />
    </div>
  );
}
