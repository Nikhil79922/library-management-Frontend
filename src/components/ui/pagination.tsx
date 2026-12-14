import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn, formatNumber } from "@/lib/utils";

interface PaginationProps {
  page: number; // zero-based, as returned by Spring
  totalPages: number;
  totalElements: number;
  size: number;
  onPageChange: (page: number) => void;
  noun?: [string, string];
  className?: string;
}

function pageWindow(current: number, total: number): Array<number | "gap"> {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i);
  const set = new Set([0, total - 1, current - 1, current, current + 1]);
  const pages = [...set].filter((p) => p >= 0 && p < total).sort((a, b) => a - b);
  const out: Array<number | "gap"> = [];
  pages.forEach((p, i) => {
    if (i > 0 && p - (pages[i - 1] as number) > 1) out.push("gap");
    out.push(p);
  });
  return out;
}

// 36px on mouse, 44px on touch screens.
const pageButton = "inline-flex h-8 min-w-8 items-center justify-center rounded-md border border-transparent text-sm transition-[background-color,color,border-color] duration-150 pointer-coarse:h-11 pointer-coarse:min-w-11";

/**
 * Sized by its own width (container queries): the numbered window needs about 450px on touch screens,
 * so narrower placements (phones, beside the catalogue's filter column) show "Page 3 of 62" instead.
 */
export function Pagination({ page, totalPages, totalElements, size, onPageChange, noun = ["result", "results"], className }: PaginationProps) {
  if (totalElements === 0) return null;
  const from = page * size + 1;
  const to = Math.min(totalElements, (page + 1) * size);

  return (
    <nav aria-label="Pagination" className={cn("@container", className ?? "mt-6")}>
      <div className="flex flex-col items-center gap-3 @2xl:flex-row @2xl:justify-between @2xl:gap-4">
        <p className="text-center text-[0.8125rem] text-muted tnum">
          Showing {formatNumber(from)}–{formatNumber(to)} of {formatNumber(totalElements)}{" "}
          {totalElements === 1 ? noun[0] : noun[1]}
        </p>
        {totalPages > 1 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onPageChange(page - 1)}
              disabled={page === 0}
              className={cn(pageButton, "text-ink-soft hover:bg-sunk disabled:opacity-40")}
              aria-label="Previous page"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="px-3 text-sm text-ink-soft tnum @md:hidden" aria-current="page">
              Page {formatNumber(page + 1)} of {formatNumber(totalPages)}
            </span>
            <div className="hidden items-center gap-1 @md:flex">
              {pageWindow(page, totalPages).map((p, i) =>
                p === "gap" ? (
                  <span key={`gap-${i}`} className="px-1 text-muted" aria-hidden="true">
                    …
                  </span>
                ) : (
                  <button
                    key={p}
                    type="button"
                    onClick={() => onPageChange(p)}
                    aria-current={p === page ? "page" : undefined}
                    className={cn(
                      pageButton,
                      "px-2 text-sm tnum transition-colors",
                      p === page ? "border-rule-strong bg-surface font-semibold text-ink shadow-card" : "text-ink-soft hover:bg-sunk",
                    )}
                  >
                    {p + 1}
                  </button>
                ),
              )}
            </div>
            <button
              type="button"
              onClick={() => onPageChange(page + 1)}
              disabled={page >= totalPages - 1}
              className={cn(pageButton, "text-ink-soft hover:bg-sunk disabled:opacity-40")}
              aria-label="Next page"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}
