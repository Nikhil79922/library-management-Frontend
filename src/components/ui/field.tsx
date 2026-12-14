import { forwardRef, useId, cloneElement, isValidElement } from "react";
import { cn } from "@/lib/utils";

/*
 * Touch screens get 16px text (iOS Safari zooms into anything smaller on focus) and a 44px minimum
 * height; mouse users keep the denser 15px / 40px controls. min-height rather than height, so callers
 * that ask for a taller control still get it.
 * Date inputs: iOS centres the value and shows nothing when empty, so left-align it like other fields.
 */
const control =
  "w-full min-w-0 rounded-md border border-rule-strong bg-surface px-3 text-base text-ink shadow-card placeholder:text-muted/80 transition-[border-color,box-shadow] duration-150 hover:border-muted/60 focus:outline-none focus-visible:outline-none focus:border-accent focus:ring-[3px] focus:ring-accent/15 disabled:cursor-not-allowed disabled:bg-sunk disabled:text-muted aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger/15 pointer-fine:text-sm [&>option]:bg-surface [&::-webkit-date-and-time-value]:text-left";
const touchHeight = "pointer-coarse:min-h-11";

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...props },
  ref,
) {
  return <input ref={ref} className={cn(control, "h-10 pointer-fine:h-9", touchHeight, className)} {...props} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...props }, ref) {
    return <textarea ref={ref} className={cn(control, "min-h-28 py-2.5 leading-relaxed", className)} {...props} />;
  },
);

export const Select = forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement> & {
    /** Classes for the positioning wrapper, e.g. to size the control inside a flex row. */
    containerClassName?: string;
  }
>(function Select({ className, containerClassName, children, ...props }, ref) {
  return (
    <div className={cn("relative min-w-0", containerClassName)}>
      <select ref={ref} className={cn(control, "h-10 appearance-none truncate pr-9 pointer-fine:h-9", touchHeight, className)} {...props}>
        {children}
      </select>
      <svg
        className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted"
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden="true"
      >
        <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
});

interface FieldProps {
  label: React.ReactNode;
  error?: string;
  hint?: React.ReactNode;
  optional?: boolean;
  className?: string;
  /** Right-aligned element next to the label (e.g. "Forgot password?"). */
  aside?: React.ReactNode;
  children: React.ReactElement<{ id?: string; "aria-invalid"?: boolean; "aria-describedby"?: string }>;
}

/** Label + control + hint/error, with ids and aria wired automatically. */
export function Field({ label, error, hint, optional, className, aside, children }: FieldProps) {
  const autoId = useId();
  const id = (isValidElement(children) && children.props.id) || autoId;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <label htmlFor={id} className="text-[0.8125rem] font-medium text-ink-soft">
          {label}
          {optional && <span className="ml-1.5 font-normal text-muted">(optional)</span>}
        </label>
        {aside}
      </div>
      {cloneElement(children, { id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy })}
      {hint && !error && (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        // Takes a hint's place with a fade; otherwise opens its own line. The margin cancels the column gap, which would arrive all at once.
        <div className={hint ? "animate-fade-in" : "-mt-1.5 open-line"}>
          <p id={errorId} role="alert" className={cn("text-xs font-medium text-danger", !hint && "pt-1.5")}>
            {error}
          </p>
        </div>
      )}
    </div>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <div className="open-line">
      <div role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
        {message}
      </div>
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  id,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
  id?: string;
}) {
  const autoId = useId();
  const switchId = id ?? autoId;
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <label htmlFor={switchId} className="text-sm font-medium text-ink-soft">
          {label}
        </label>
        {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
      </div>
      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          // The track stays 24px tall; the ::after layer widens the tap area to 44px on touch screens.
          "relative mt-0.5 inline-flex h-6 w-10 shrink-0 items-center rounded-full border transition-colors duration-200 pointer-coarse:after:absolute pointer-coarse:after:-inset-2.5",
          checked ? "border-accent bg-accent" : "border-rule-strong bg-sunk",
        )}
      >
        <span
          className={cn(
            "inline-block size-4.5 rounded-full bg-surface shadow transition-transform duration-300 ease-settle",
            checked ? "translate-x-[1.1rem]" : "translate-x-[0.15rem]",
          )}
        />
      </button>
    </div>
  );
}
