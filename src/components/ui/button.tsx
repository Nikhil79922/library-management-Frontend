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
  "relative inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium select-none transition-[background-color,color,border-color,box-shadow,opacity,scale] duration-150 ease-out active:scale-[0.97] active:duration-75 disabled:pointer-events-none disabled:opacity-55";

const variants: Record<Variant, string> = {
  primary: "bg-green text-on-green hover:bg-green-hover shadow-[inset_0_-1px_0_rgba(0,0,0,0.18)]",
  secondary: "bg-surface text-ink border border-rule-strong hover:border-ink-soft hover:bg-sunk/40",
  ghost: "text-ink-soft hover:text-ink hover:bg-sunk",
  danger: "bg-danger text-white hover:brightness-110 dark:text-[#1a0b0a]",
  "quiet-danger": "text-danger hover:bg-danger-soft",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-sm rounded-md pointer-coarse:h-11",
  md: "h-10 px-4 text-sm rounded-md pointer-coarse:h-11",
  // Wide buttons travel further for the same scale, so they press a little less.
  lg: "h-12 px-6 text-base rounded-lg active:scale-[0.985]",
  icon: "h-9 w-9 rounded-md active:scale-[0.92] pointer-coarse:size-11",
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
