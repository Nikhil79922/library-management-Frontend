import { cn } from "@/lib/utils";

/**
 * The dark green band behind the top of Home and Membership: cloth right across the window (a border image drawn
 * outside the box, so the page never scrolls sideways) with a brass hairline along its foot. It sits behind its
 * section (absolute, -z-10), so the section needs `relative isolate`; `className` sets where its foot falls, and
 * `children` add anything drawn on the cloth, such as Home's faint shelves.
 */
export function ReadingRoomBand({ className, children }: { className?: string; children?: React.ReactNode }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "dark pointer-events-none absolute inset-x-0 -top-7 bottom-0 -z-10 [--band:#12231c] [border-image:linear-gradient(to_top,color-mix(in_oklab,var(--brass)_60%,var(--band))_0_1px,var(--band)_1px)_fill_0//0_100vmax] sm:-top-10 short:-top-5 [html.dark_&]:[--band:#172b22]",
        className,
      )}
    >
      {/* The same fine weave as the library card. */}
      <div className="absolute inset-0 [border-image:repeating-linear-gradient(45deg,rgb(255_255_255/0.022)_0_1px,transparent_1px_4px)_fill_0//0_100vmax]" />
      {children}
    </div>
  );
}
