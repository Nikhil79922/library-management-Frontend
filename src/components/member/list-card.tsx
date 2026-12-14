import { cn } from "@/lib/utils";

/*
 * Skin for a <Listing> inside a white panel: rows run edge to edge, the pagination sits in a footer
 * strip, and the empty or error state loses its dashed frame (the panel already frames it).
 * Listing lives in the shared library code, so it is dressed from here rather than changed.
 */
const skin = [
  "[&>div>ul]:border-b-0",
  "[&>div>nav]:mt-0 [&>div>nav]:border-t [&>div>nav]:border-rule [&>div>nav]:bg-sunk/30 [&>div>nav]:px-4 [&>div>nav]:py-2.5 sm:[&>div>nav]:px-5",
  "[&>.border-dashed]:m-0 [&>.border-dashed]:rounded-none [&>.border-dashed]:border-0 [&>.border-dashed]:py-12",
  "[&>[role=status]]:px-4 sm:[&>[role=status]]:px-5",
].join(" ");

/** A panel holding a paged list, with optional filter tabs along its top edge. Rows can lay themselves out by its width (@container). */
export function ListCard({ tabs, className, children }: { tabs?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("@container overflow-hidden rounded-xl border border-rule bg-surface shadow-card", skin, className)}>
      {tabs}
      {children}
    </div>
  );
}

/** FilterTabs classes that line the tabs up with the rows of a ListCard. */
export const cardTabs = "mx-0 px-1 sm:mx-0 sm:px-2";

/** Rows in a ListCard share this padding, so their edges line up with the tabs and the footer. */
export const cardRow = "px-4 sm:px-5";

/** Label on the left, value on the right: the facts of a panel, ruled off from each other. */
export function Facts({ rows, className }: { rows: Array<[label: string, value: React.ReactNode]>; className?: string }) {
  return (
    <dl className={cn("divide-y divide-rule", className)}>
      {rows.map(([label, value]) => (
        <div key={label} className={cn("flex items-baseline justify-between gap-6 py-3 text-sm", cardRow)}>
          <dt className="shrink-0 text-muted">{label}</dt>
          <dd className="min-w-0 text-right font-medium text-ink wrap-anywhere tnum">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
