import type { StaticImageData } from "next/image";
import { cn } from "@/lib/utils";
import row0 from "./spines/row-0.webp";
import row1 from "./spines/row-1.webp";
import row2 from "./spines/row-2.webp";
import row3 from "./spines/row-3.webp";

/*
 * Each shelf is a picture of a row of spines (public-domain titles, used only as scenery) that tiles
 * sideways. Drawn live it was two thousand elements of rotated text, too much for a modest graphics
 * card to move smoothly; as a picture it's one layer a row, and it never runs out on a wide screen.
 */
const ROWS: StaticImageData[] = [row0, row1, row2, row3];

/** Shelves that drift slowly past each other. Sits inside a dark box (Lamp), whose tokens colour the shelf boards. */
export function SpineWall({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 flex select-none flex-col justify-center", className)}>
      {Array.from({ length: rows }, (_, i) => {
        const img = ROWS[i % ROWS.length];
        return (
          <div key={i} className="shrink-0 overflow-hidden border-b-[10px] border-sunk pt-3">
            <div
              className="shelf"
              style={
                {
                  "--tile": `calc(var(--shelf) * ${(img.width / img.height).toFixed(4)})`,
                  backgroundImage: `url(${img.src})`,
                  animationDuration: `${95 + i * 22}s`,
                  animationDirection: i % 2 ? "reverse" : "normal",
                } as React.CSSProperties
              }
            />
          </div>
        );
      })}
    </div>
  );
}
