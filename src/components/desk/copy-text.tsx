"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

/** An identifier with a button that copies it. Set in the monospaced face, like other record numbers. */
export function CopyText({ value, label, className }: { value: string; label: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(t);
  }, [copied]);

  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
        } catch {
          toast.error("Couldn’t copy. Select the text instead.");
        }
      }}
      aria-label={copied ? `${label} copied` : `Copy ${label} ${value}`}
      className={cn(
        "-mx-1 inline-flex max-w-full items-center gap-1.5 rounded px-1 text-left font-mono text-[0.8125rem] leading-6 text-ink-soft transition-colors hover:bg-sunk hover:text-ink pointer-coarse:min-h-11",
        className,
      )}
    >
      <span className="min-w-0 break-all select-text tnum">{value}</span>
      {copied ? <Check className="size-3.5 shrink-0 text-ok" aria-hidden="true" /> : <Copy className="size-3.5 shrink-0 text-muted" aria-hidden="true" />}
    </button>
  );
}
