"use client";

import { useRef, useState } from "react";
import * as RadixDialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { AutoHeight } from "@/components/motion/auto-height";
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

/** Below this a dialog is a sheet on the bottom edge (Tailwind's `max-sm`). */
const PHONE = "(max-width: 639.98px)";

/**
 * Lets a sheet be pulled down by its header and let go to close it. Further than 110px, or a quick
 * flick, closes; anything less springs back, and so does a dialog that refuses to close (one that's saving).
 */
function useSheetDrag(close: () => void) {
  const drag = useRef<{ id: number; sheet: HTMLElement; startY: number; y: number; time: number; speed: number } | null>(null);

  const springBack = (sheet: HTMLElement, y: number) => {
    sheet.style.transform = "";
    if (y > 0) sheet.animate([{ transform: `translateY(${y}px)` }, { transform: "none" }], { duration: 320, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
  };

  return {
    onPointerDown(e: React.PointerEvent<HTMLElement>) {
      const sheet = e.currentTarget.closest<HTMLElement>("[role=dialog]");
      if (!sheet || e.pointerType === "mouse" || (e.target as Element).closest("button") || !window.matchMedia(PHONE).matches) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { id: e.pointerId, sheet, startY: e.clientY, y: 0, time: e.timeStamp, speed: 0 };
    },
    onPointerMove(e: React.PointerEvent) {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      const y = Math.max(0, e.clientY - d.startY);
      // px per ms, smoothed, so a flick counts however slowly the pull began.
      d.speed = d.speed * 0.6 + ((y - d.y) / Math.max(1, e.timeStamp - d.time)) * 0.4;
      d.time = e.timeStamp;
      d.y = y;
      d.sheet.style.transform = `translateY(${d.y}px)`;
    },
    onPointerUp(e: React.PointerEvent) {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      drag.current = null;
      const flicked = d.y > 24 && d.speed > 0.35 && e.timeStamp - d.time < 100;
      if (d.y < 110 && !flicked) return springBack(d.sheet, d.y);
      d.sheet.style.setProperty("--drag", `${d.y}px`); // where sheet-out starts from
      close();
      setTimeout(() => {
        if (d.sheet.isConnected && d.sheet.dataset.state === "open") springBack(d.sheet, d.y);
      }, 60);
    },
    onPointerCancel(e: React.PointerEvent) {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      drag.current = null;
      springBack(d.sheet, d.y);
    },
  };
}

/** iOS lays the on-screen keyboard over the page, so a sheet on the bottom edge has to be lifted clear of it. */
function liftAboveKeyboard(sheet: HTMLElement | null) {
  const view = window.visualViewport;
  if (!sheet || !view) return;
  const onResize = () => {
    const covered = view.scale === 1 ? window.innerHeight - view.height - view.offsetTop : 0;
    sheet.style.setProperty("--keyboard", `${covered > 80 ? Math.round(covered) : 0}px`);
  };
  view.addEventListener("resize", onResize);
  view.addEventListener("scroll", onResize);
  return () => {
    view.removeEventListener("resize", onResize);
    view.removeEventListener("scroll", onResize);
  };
}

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
  const closeButton = useRef<HTMLButtonElement>(null);
  const drag = useSheetDrag(() => closeButton.current?.click());

  return (
    <RadixDialog.Portal>
      {/* The blur is for desktop only: on a phone's GPU it costs more frames than it's worth. */}
      <RadixDialog.Overlay className="fixed inset-0 z-50 bg-[#0c111d]/50 dark:bg-black/70 data-[state=open]:animate-overlay-in data-[state=closed]:animate-overlay-out" />
      <RadixDialog.Content
        ref={liftAboveKeyboard}
        data-lenis-prevent
        className={cn(
          "fixed z-50 flex max-w-lg flex-col overflow-hidden border-rule-strong bg-surface shadow-pop focus:outline-none data-[state=closed]:pointer-events-none",
          // From sm: centred with inset + auto margins rather than translate(-50%), so there's no half-pixel blur and the animation owns transform.
          "sm:inset-0 sm:m-auto sm:h-fit sm:max-h-[min(90dvh,760px)] sm:w-[calc(100vw-2rem)] sm:rounded-xl sm:border sm:border-rule sm:data-[state=open]:animate-dialog-in sm:data-[state=closed]:animate-dialog-out",
          // Phones: a sheet on the bottom edge, within reach of a thumb.
          "max-sm:inset-x-0 max-sm:bottom-(--keyboard,0px) max-sm:max-h-[calc(92dvh-var(--keyboard,0px))] max-sm:max-w-none max-sm:rounded-t-[14px] max-sm:border-t max-sm:pb-[env(safe-area-inset-bottom)] max-sm:data-[state=open]:animate-sheet-in max-sm:data-[state=closed]:animate-sheet-out",
          className,
        )}
      >
        <div className="relative flex shrink-0 items-start justify-between gap-4 border-b border-rule px-5 pb-3.5 pt-4 max-sm:touch-none max-sm:pt-7 sm:px-6" {...drag}>
          <span aria-hidden="true" className="absolute left-1/2 top-2.5 h-1 w-10 -translate-x-1/2 rounded-full bg-rule-strong sm:hidden" />
          <div className="min-w-0 wrap-break-word">
            <RadixDialog.Title className="text-lg font-semibold leading-7 text-ink">{title}</RadixDialog.Title>
            {description ? (
              <RadixDialog.Description className="mt-1 text-sm text-muted">{description}</RadixDialog.Description>
            ) : (
              <RadixDialog.Description className="sr-only">{title}</RadixDialog.Description>
            )}
          </div>
          <RadixDialog.Close
            ref={closeButton}
            className="-mr-2 -mt-1 inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted pointer-coarse:size-11 transition-[background-color,color,scale] duration-150 hover:bg-sunk hover:text-ink active:scale-90 active:duration-75"
            aria-label="Close"
          >
            <X className="size-4" />
          </RadixDialog.Close>
        </div>
        <div className="overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
          <AutoHeight>{children}</AutoHeight>
        </div>
      </RadixDialog.Content>
    </RadixDialog.Portal>
  );
}
