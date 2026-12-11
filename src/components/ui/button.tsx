import { forwardRef } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { Spinner } from "./spinner";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "quiet-danger";
type Size = "sm" | "md" | "lg" | "icon";

/*
  Press feedback: the button sinks quickly (75ms while :active) and springs back at the slower base
  duration on release. Tailwind v4's scale-* sets the `scale` property, so that is what transitions.
*/
const base =
  "group/btn relative isolate inline-flex items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-full select-none caps transition-[color,border-color,opacity,scale] duration-300 ease-out active:scale-[0.97] active:duration-75 disabled:pointer-events-none disabled:opacity-45 " +
  // The fill: a disc-edged panel that rises from below on hover and keeps rising out of the top on leave.
  "before:absolute before:inset-0 before:-z-10 before:origin-bottom before:scale-y-0 before:transition-[scale] before:duration-500 before:ease-[cubic-bezier(0.16,1,0.3,1)] hover:before:scale-y-100 focus-visible:before:scale-y-100";

const variants: Record<Variant, string> = {
  primary: "bg-ink text-paper hover:text-on-accent focus-visible:text-on-accent before:bg-accent",
  secondary: "border border-rule-strong text-ink hover:border-ink hover:text-paper focus-visible:text-paper before:bg-ink",
  ghost: "text-ink-soft hover:text-ink before:bg-sunk",
  danger: "bg-danger text-paper before:bg-black/20",
  "quiet-danger": "text-danger before:bg-danger-soft",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-4 pointer-coarse:h-11",
  md: "h-10 px-5 pointer-coarse:h-11",
  // Wide buttons travel further for the same scale, so they press a little less.
  lg: "h-13 px-8 active:scale-[0.985]",
  icon: "size-9 active:scale-[0.92] pointer-coarse:size-11",
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = "primary", size = "md", loading, disabled, children, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(base, variants[variant], sizes[size], className)}
      {...props}
    >
      {loading && (
        <span className="absolute inset-0 flex animate-fade-in items-center justify-center">
          <Spinner className="size-4" />
        </span>
      )}
      {/* Opacity rather than visibility: the label crossfades and stays the button's accessible name. */}
      <span className={cn("inline-flex items-center gap-2 transition-opacity duration-150", loading && "opacity-0")}>{children}</span>
    </button>
  );
});

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  className,
  children,
  ...props
}: React.ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return (
    <Link href={href} className={cn(base, variants[variant], sizes[size], className)} {...props}>
      {children}
    </Link>
  );
}
