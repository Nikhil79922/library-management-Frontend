"use client";

import { Fragment, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

interface OtpInputProps {
  value: string;
  onChange: (value: string) => void;
  onComplete?: (value: string) => void;
  length?: number;
  invalid?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  id?: string;
  "aria-describedby"?: string;
}

/**
 * Six separate digit boxes with paste, backspace and arrow-key support. The boxes share the form's full
 * width and are 56px tall, so they're easy to hit with a thumb; a six-digit code is split three and three,
 * the way people read it out. A wrong code gives the row one short shake (not under reduced motion).
 */
export function OtpInput({
  value,
  onChange,
  onComplete,
  length = 6,
  invalid,
  disabled,
  autoFocus,
  id,
  "aria-describedby": describedBy,
}: OtpInputProps) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const row = useRef<HTMLDivElement>(null);
  const wasInvalid = useRef(!!invalid);
  const digits = Array.from({ length }, (_, i) => value[i] ?? "");

  useEffect(() => {
    const el = row.current;
    if (invalid && !wasInvalid.current && el && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.animate(
        [
          { transform: "translateX(0)" },
          { transform: "translateX(-6px)" },
          { transform: "translateX(5px)" },
          { transform: "translateX(-3px)" },
          { transform: "translateX(0)" },
        ],
        { duration: 340, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
      );
    }
    wasInvalid.current = !!invalid;
  }, [invalid]);

  const commit = (next: string) => {
    const clean = next.replace(/\D/g, "").slice(0, length);
    onChange(clean);
    if (clean.length === length) onComplete?.(clean);
    return clean;
  };

  const focus = (i: number) => refs.current[Math.max(0, Math.min(length - 1, i))]?.focus();

  return (
    // Tighter gaps (and no middle break) below 360px keep six boxes near 44px wide on a 320px phone.
    <div
      ref={row}
      className="flex items-center gap-1 min-[360px]:gap-2 sm:gap-2.5"
      role="group"
      aria-label="One-time code"
      aria-describedby={describedBy}
    >
      {digits.map((d, i) => (
        <Fragment key={i}>
          {length === 6 && i === 3 && (
            <span aria-hidden="true" className="hidden h-0.5 w-2.5 shrink-0 rounded-full bg-rule-strong min-[360px]:block" />
          )}
          <input
            ref={(el) => {
              refs.current[i] = el;
            }}
            id={i === 0 ? id : undefined}
            inputMode="numeric"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            pattern="[0-9]*"
            maxLength={length}
            aria-label={`Digit ${i + 1}`}
            aria-invalid={invalid || undefined}
            disabled={disabled}
            autoFocus={autoFocus && i === 0}
            value={d}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => {
              const raw = e.target.value.replace(/\D/g, "");
              if (!raw) return;
              if (raw.length > 1) {
                // Paste or autofill into one box.
                const clean = commit(value.slice(0, i) + raw);
                focus(clean.length);
                return;
              }
              const chars = digits.slice();
              chars[i] = raw;
              const clean = commit(chars.join(""));
              if (clean.length > i) focus(i + 1);
            }}
            onKeyDown={(e) => {
              if (e.key === "Backspace") {
                e.preventDefault();
                const chars = digits.slice();
                if (chars[i]) {
                  chars[i] = "";
                  onChange(chars.join("").slice(0, i) + chars.slice(i + 1).join(""));
                } else if (i > 0) {
                  chars[i - 1] = "";
                  onChange(chars.slice(0, i - 1).join("") + chars.slice(i).join(""));
                  focus(i - 1);
                }
              } else if (e.key === "ArrowLeft") {
                e.preventDefault();
                focus(i - 1);
              } else if (e.key === "ArrowRight") {
                e.preventDefault();
                focus(i + 1);
              }
            }}
            className={cn(
              "h-14 w-full min-w-0 flex-1 rounded-lg border bg-surface text-center text-[1.625rem] font-semibold text-ink caret-accent shadow-card tnum",
              "transition-[border-color,box-shadow,background-color] duration-150 hover:border-muted/60",
              "focus:border-accent focus:outline-none focus:ring-[3px] focus:ring-accent/15",
              "disabled:cursor-not-allowed disabled:opacity-60",
              d ? "border-ink-soft/50" : "border-rule-strong",
              invalid && "border-danger bg-danger-soft/50 hover:border-danger focus:border-danger focus:ring-danger/15",
            )}
          />
        </Fragment>
      ))}
    </div>
  );
}
