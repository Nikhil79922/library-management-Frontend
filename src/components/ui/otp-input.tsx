"use client";

import { useRef } from "react";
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

/** Six separate digit boxes with paste, backspace and arrow-key support. */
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
  const digits = Array.from({ length }, (_, i) => value[i] ?? "");

  const commit = (next: string) => {
    const clean = next.replace(/\D/g, "").slice(0, length);
    onChange(clean);
    if (clean.length === length) onComplete?.(clean);
    return clean;
  };

  const focus = (i: number) => refs.current[Math.max(0, Math.min(length - 1, i))]?.focus();

  return (
    // Tighter gaps below 360px keep six boxes near 44px wide on a 320px phone.
    <div className="flex gap-1.5 min-[360px]:gap-2 sm:gap-2.5" role="group" aria-label="One-time code" aria-describedby={describedBy}>
      {digits.map((d, i) => (
        <input
          key={i}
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
            "h-12 w-full min-w-0 max-w-12 rounded-md border bg-surface text-center text-xl font-semibold text-ink shadow-card tnum transition-[border-color,box-shadow,transform] duration-150 focus:outline-none focus:border-accent focus:ring-[3px] focus:ring-accent/15",
            d ? "border-ink-soft/60" : "border-rule-strong",
            invalid && "border-danger focus:border-danger focus:ring-danger/15",
          )}
        />
      ))}
    </div>
  );
}
