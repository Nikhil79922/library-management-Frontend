import { forwardRef } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { Spinner } from "./spinner";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "quiet-danger";
type Size = "xs" | "sm" | "md" | "lg" | "icon";

/* Plain, solid controls. Only colour changes on hover; a press sinks the button by a hair. */
const base =
  "relative inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium select-none transition-[color,background-color,border-color,box-shadow,scale] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0";

const variants: Record<Variant, string> = {
  primary: "bg-accent text-on-accent shadow-card hover:bg-accent-hover",
  secondary: "border border-rule-strong bg-surface text-ink shadow-card hover:bg-sunk",
  ghost: "text-ink-soft hover:bg-sunk hover:text-ink",
  danger: "bg-danger text-white shadow-card hover:bg-danger/90 dark:text-paper",
  "quiet-danger": "text-danger hover:bg-danger-soft",
};

const sizes: Record<Size, string> = {
  xs: "h-7 px-2.5 text-[0.8125rem] pointer-coarse:h-10",
  sm: "h-8 px-3 pointer-coarse:h-11",
  md: "h-9 px-4 pointer-coarse:h-11",
  lg: "h-11 px-6 text-[0.9375rem]",
  icon: "size-9 pointer-coarse:size-11",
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
      {/* Opacity rather than visibility: the label stays the button's accessible name while it works. */}
      <span className={cn("inline-flex items-center gap-2", loading && "opacity-0")}>{children}</span>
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
