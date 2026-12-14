"use client";

import { Fragment, useId, useRef, useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ChevronDown, ChevronsUpDown, Search } from "lucide-react";
import type { PageResponse } from "@/lib/api/types";
import { errorMessage } from "@/lib/api/client";
import { scrollToTopOf } from "@/lib/scroll";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { Input } from "./field";
import { EmptyState } from "./misc";
import { Pagination } from "./pagination";

/*
 * Tables for the staff side: real <table>s in a card, a header row that sorts, compact rows, and the
 * paging under them. On a narrow screen the table scrolls sideways inside its card.
 */

export interface Column<T> {
  key: string;
  header: React.ReactNode;
  cell: (row: T) => React.ReactNode;
  /** The API's sort field. Makes the heading a button that sorts by it. */
  sort?: string;
  /** Direction of the first click on this heading. Dates usually want newest first. */
  firstDir?: "asc" | "desc";
  align?: "left" | "right";
  /** On both the heading and the cells, e.g. "w-32" or "hidden lg:table-cell". */
  className?: string;
}

/** "field,dir", as Spring takes it. */
export interface TableSort {
  value: string;
  onChange: (value: string) => void;
}

interface TableProps<T> {
  rows: T[];
  columns: Column<T>[];
  sort?: TableSort;
  /** Opens a row to show more beneath it. Adds a chevron at the end of each row. */
  expand?: (row: T) => React.ReactNode;
  /** Names a row for screen readers: "Details of …". Needed with expand. */
  rowLabel?: (row: T) => string;
  /** Buttons at the right end of a row. */
  actions?: (row: T) => React.ReactNode;
  /** Read out before the table. */
  caption?: string;
  /** Below this the table scrolls sideways. */
  minWidth?: string;
  /** Lightens the rows while the next page loads. */
  dimmed?: boolean;
  rowKey?: (row: T) => React.Key;
}

const cellPad = "px-3 first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5";

function SortHeading({ column, sort }: { column: Column<unknown>; sort: TableSort }) {
  const [field, dir] = sort.value.split(",");
  const active = field === column.sort;
  const next = active ? (dir === "asc" ? "desc" : "asc") : (column.firstDir ?? "asc");
  const Icon = !active ? ChevronsUpDown : dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={() => sort.onChange(`${column.sort},${next}`)}
      className={cn(
        "-mx-1.5 inline-flex h-7 items-center gap-1 rounded px-1.5 transition-colors hover:bg-rule/60 hover:text-ink",
        active && "text-ink",
        column.align === "right" && "flex-row-reverse",
      )}
    >
      {column.header}
      <Icon className={cn("size-3.5", !active && "opacity-50")} aria-hidden="true" />
    </button>
  );
}

export function Table<T extends { id: number | string }>({
  rows,
  columns,
  sort,
  expand,
  rowLabel,
  actions,
  caption,
  minWidth = "min-w-[720px]",
  dimmed,
  rowKey = (row) => row.id,
}: TableProps<T>) {
  const span = columns.length + (actions ? 1 : 0) + (expand ? 1 : 0);
  return (
    // relative: the hidden "Actions" and "Details" headings are absolutely placed, and must be clipped here.
    <div className="relative overflow-x-auto overscroll-x-contain" data-lenis-prevent-horizontal>
      <table className={cn("w-full border-collapse text-sm", minWidth)}>
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="border-b border-rule bg-sunk/70">
            {columns.map((c) => {
              const [field, dir] = sort?.value.split(",") ?? [];
              const sorted = c.sort && field === c.sort ? (dir === "asc" ? "ascending" : "descending") : undefined;
              return (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={sorted}
                  className={cn("h-10 whitespace-nowrap text-left text-xs font-medium text-muted", cellPad, c.align === "right" && "text-right", c.className)}
                >
                  {c.sort && sort ? <SortHeading column={c as Column<unknown>} sort={sort} /> : c.header}
                </th>
              );
            })}
            {actions && (
              <th scope="col" className={cn("text-right", cellPad)}>
                <span className="sr-only">Actions</span>
              </th>
            )}
            {expand && (
              <th scope="col" className={cn("w-12", cellPad)}>
                <span className="sr-only">Details</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody className={cn("transition-opacity duration-200", dimmed && "opacity-55")}>
          {rows.map((row) => (
            <Row key={rowKey(row)} row={row} columns={columns} actions={actions} expand={expand} rowLabel={rowLabel} span={span} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Row<T extends { id: number | string }>({
  row,
  columns,
  actions,
  expand,
  rowLabel,
  span,
}: {
  row: T;
  columns: Column<T>[];
  actions?: (row: T) => React.ReactNode;
  expand?: (row: T) => React.ReactNode;
  rowLabel?: (row: T) => string;
  span: number;
}) {
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  return (
    <Fragment>
      <tr className={cn("border-b border-rule transition-colors last:border-b-0 hover:bg-sunk/50", open && "border-b-0 bg-sunk/50")}>
        {columns.map((c) => (
          <td key={c.key} className={cn("py-2.5 align-middle text-ink-soft", cellPad, c.align === "right" && "text-right tnum", c.className)}>
            {c.cell(row)}
          </td>
        ))}
        {actions && (
          <td className={cn("py-2 text-right align-middle", cellPad)}>
            <div className="flex items-center justify-end gap-1.5">{actions(row)}</div>
          </td>
        )}
        {expand && (
          <td className={cn("py-2 text-right align-middle", cellPad)}>
            <button
              type="button"
              aria-expanded={open}
              aria-controls={open ? detailsId : undefined}
              aria-label={`Details of ${rowLabel?.(row) ?? row.id}`}
              onClick={() => setOpen((o) => !o)}
              className="inline-flex size-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-rule/70 hover:text-ink pointer-coarse:size-11"
            >
              <ChevronDown className={cn("size-4 transition-transform duration-200", open && "rotate-180")} aria-hidden="true" />
            </button>
          </td>
        )}
      </tr>
      {expand && open && (
        <tr id={detailsId} className="border-b border-rule bg-sunk/50 last:border-b-0">
          <td colSpan={span} className="px-4 pb-5 pt-1 sm:px-5">
            {expand(row)}
          </td>
        </tr>
      )}
    </Fragment>
  );
}

/**
 * A paged API list as a table in a card: loading rows, errors, the empty case, and paging.
 * `toolbar` sits at the top of the card (filters, search); `scope` names what the list shows so a
 * new filter starts at its own top.
 */
export function DataTable<T extends { id: number }>({
  query,
  toolbar,
  empty,
  noun,
  onPageChange,
  className,
  ...table
}: Omit<TableProps<T>, "rows" | "dimmed"> & {
  query: UseQueryResult<PageResponse<T>>;
  toolbar?: React.ReactNode;
  empty: { title: string; description?: React.ReactNode; action?: React.ReactNode };
  noun: [string, string];
  onPageChange: (page: number) => void;
  className?: string;
}) {
  const top = useRef<HTMLDivElement>(null);
  const data = query.data;

  let body: React.ReactNode;
  if (query.isPending) {
    body = <SkeletonRows columns={table.columns.length + (table.actions ? 1 : 0)} />;
  } else if (query.isError) {
    body = (
      <EmptyState
        className="m-4 border-0"
        title="This list couldn’t load"
        description={errorMessage(query.error)}
        action={
          <Button variant="secondary" onClick={() => void query.refetch()}>
            Try again
          </Button>
        }
      />
    );
  } else if (data!.totalElements === 0) {
    body = <EmptyState className="m-4 border-0" {...empty} />;
  } else {
    body = <Table rows={data!.content} dimmed={query.isPlaceholderData} {...table} />;
  }

  return (
    <div ref={top} className={cn("scroll-mt-20 overflow-hidden rounded-lg border border-rule bg-surface shadow-card", className)}>
      {toolbar && <div className="border-b border-rule px-4 py-3 sm:px-5">{toolbar}</div>}
      {body}
      {data && data.totalElements > 0 && (
        <div className="border-t border-rule px-4 py-2.5 sm:px-5">
          <Pagination
            className="mt-0"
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
      )}
    </div>
  );
}

function SkeletonRows({ columns }: { columns: number }) {
  return (
    <div role="status" aria-label="Loading">
      <div className="h-10 border-b border-rule bg-sunk/70" />
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex items-center gap-6 border-b border-rule px-4 py-3.5 last:border-b-0 sm:px-5">
          {Array.from({ length: Math.min(columns, 5) }, (_, j) => (
            <div key={j} className={cn("skeleton h-4 rounded", j === 0 ? "w-1/4" : "w-1/6")} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Filters on the left, sort and actions on the right, wrapping on a narrow screen. */
export function Toolbar({ children, end, className }: { children?: React.ReactNode; end?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-3", className)}>
      <div className="flex min-w-0 flex-wrap items-end gap-2">{children}</div>
      {end && <div className="flex flex-wrap items-end gap-2">{end}</div>}
    </div>
  );
}

/** A text box with a magnifier. */
export function SearchInput({ label, className, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <div className={cn("relative min-w-0", className)}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
      <Input type="search" aria-label={label} placeholder={label} className="pl-8" {...props} />
    </div>
  );
}

/** A main line and a quieter one under it, both cut short rather than wrapping. */
export function TwoLine({ primary, secondary, className }: { primary: React.ReactNode; secondary?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0 max-w-[28rem]", className)}>
      <div className="truncate font-medium text-ink">{primary}</div>
      {secondary && <div className="truncate text-[0.8125rem] text-muted">{secondary}</div>}
    </div>
  );
}

/** A record number, set in the monospaced face so columns of them line up. */
export function IdCell({ id, prefix = "#" }: { id: number | string; prefix?: string }) {
  return (
    <span className="font-mono text-[0.8125rem] text-muted tnum">
      {prefix}
      {id}
    </span>
  );
}
