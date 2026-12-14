"use client";

import { Select } from "@/components/ui/field";
import { cn } from "@/lib/utils";

/** Order for a whole list, sitting at the right end of its toolbar. */
export function SortSelect<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
  /** Sizes the control, e.g. "w-full sm:w-48". */
  className?: string;
}) {
  return (
    <Select aria-label={label} containerClassName={cn("w-48", className)} value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Select>
  );
}
