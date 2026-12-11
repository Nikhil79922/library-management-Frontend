"use client";

import { useState } from "react";
import * as RadixDialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Radix keeps the content mounted while its `data-state=closed` exit animation runs. Callers often
 * clear the state that rendered the content at the same moment they close (`{state && <DialogContent/>}`),
 * so while closing this keeps showing the last open children and the dialog can animate out instead of vanishing.
 */
export function Dialog({ open, children, ...props }: React.ComponentProps<typeof RadixDialog.Root>) {
  const [lastOpenChildren, setLastOpenChildren] = useState<React.ReactNode>(open ? children : null);
  if (open && children !== lastOpenChildren) setLastOpenChildren(children);

  return (
    <RadixDialog.Root open={open} {...props}>
      {open === undefined || open ? children : lastOpenChildren}
    </RadixDialog.Root>
  );
}

export const DialogTrigger = RadixDialog.Trigger;
export const DialogClose = RadixDialog.Close;

export function DialogContent({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <RadixDialog.Portal>
      <RadixDialog.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[3px] data-[state=open]:animate-overlay-in data-[state=closed]:animate-overlay-out" />
      {/* Centred with inset + auto margins rather than translate(-50%): no half-pixel blur, and the animation owns transform. */}
      <RadixDialog.Content
        data-lenis-prevent
        className={cn(
          "fixed inset-0 z-50 m-auto flex h-fit max-h-[min(90dvh,760px)] w-[calc(100vw-2rem)] max-w-lg flex-col overflow-hidden rounded-xl border border-rule-strong bg-surface shadow-pop focus:outline-none data-[state=open]:animate-dialog-in data-[state=closed]:pointer-events-none data-[state=closed]:animate-dialog-out",
          className,
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-rule px-5 pb-4 pt-5 sm:px-6">
          <div className="min-w-0 wrap-break-word">
            <RadixDialog.Title className="font-display text-3xl leading-tight text-ink">{title}</RadixDialog.Title>
            {description ? (
              <RadixDialog.Description className="mt-1 text-sm text-muted">{description}</RadixDialog.Description>
            ) : (
              <RadixDialog.Description className="sr-only">{title}</RadixDialog.Description>
            )}
          </div>
          <RadixDialog.Close
            className="-mr-2 -mt-1 inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted pointer-coarse:size-11 transition-[background-color,color,scale] duration-150 hover:bg-sunk hover:text-ink active:scale-90 active:duration-75"
            aria-label="Close"
          >
            <X className="size-4" />
          </RadixDialog.Close>
        </div>
        <div className="overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">{children}</div>
      </RadixDialog.Content>
    </RadixDialog.Portal>
  );
}
