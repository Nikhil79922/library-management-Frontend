"use client";

import { Suspense, useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Mark } from "@/components/brand";

/*
 * The page curtain: a sheet in the page colour, with a thin accent leading edge, that rises over the
 * page, holds while the next route commits, then lifts away. It covers moves between the public pages, sign-in and
 * the library itself. Pages inside the library use the quicker PageTransition instead.
 */

const EASE = "cubic-bezier(0.76, 0, 0.24, 1)";
const COVER_MS = 560;
const REVEAL_MS = 720;
/** If a navigation never commits, don't leave the visitor behind the curtain. */
const FAILSAFE_MS = 3500;

let sheet: HTMLElement | null = null;
let covered = false;
let failsafe: ReturnType<typeof setTimeout> | undefined;

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Navigation options for a move made behind the curtain, so pages don't animate a second time. */
export const CURTAIN = { transitionTypes: ["curtain"] };

/** Raise the curtain. Resolves once the page is hidden (immediately under reduced motion). */
export async function coverPage(): Promise<void> {
  if (typeof window === "undefined" || !sheet || covered || still()) return;
  covered = true;
  sheet.style.visibility = "visible";
  sheet.style.viewTransitionName = "curtain"; // keeps it on top if a view transition runs underneath
  clearTimeout(failsafe);
  failsafe = setTimeout(() => void revealPage(), FAILSAFE_MS);
  sheet.querySelector<HTMLElement>("[data-mark]")?.animate(
    [{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }],
    { duration: 420, delay: 200, easing: "cubic-bezier(0.16,1,0.3,1)", fill: "both" },
  );
  await sheet
    .animate([{ transform: "translateY(100%)" }, { transform: "none" }], { duration: COVER_MS, easing: EASE, fill: "both" })
    .finished.catch(() => {});
}

/** Lift the curtain. */
export async function revealPage(): Promise<void> {
  if (!sheet || !covered) return;
  covered = false;
  clearTimeout(failsafe);
  await sheet
    .animate([{ transform: "none" }, { transform: "translateY(-101%)" }], { duration: REVEAL_MS, easing: EASE, fill: "both" })
    .finished.catch(() => {});
  if (!covered && sheet) {
    sheet.style.visibility = "hidden";
    sheet.style.viewTransitionName = "";
  }
}

/** Public pages and sign-in; everything else is inside the library. */
const PUBLIC = /^\/(login|register|verify|forgot-password|reset-password|admin\/login)?$/;

function internalTarget(e: MouseEvent): URL | null {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  const a = (e.target as Element | null)?.closest?.("a");
  if (!a || a.target === "_blank" || a.hasAttribute("download")) return null;
  const url = new URL(a.href, window.location.href);
  if (url.origin !== window.location.origin || url.pathname.startsWith("/oauth2/authorization")) return null;
  if (url.pathname === window.location.pathname) return null;
  return url;
}

export function Curtain() {
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    sheet = ref.current;
    // Capture phase on window, so the click is claimed before Next's <Link> handler sees it.
    const onClick = (e: MouseEvent) => {
      const url = internalTarget(e);
      if (!url || still()) return;
      if (!PUBLIC.test(window.location.pathname) && !PUBLIC.test(url.pathname)) return;
      e.preventDefault();
      const href = url.pathname + url.search + url.hash;
      router.prefetch(href);
      void coverPage().then(() => router.push(href, CURTAIN));
    };
    window.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("click", onClick, true);
      sheet = null;
    };
  }, [router]);

  return (
    <>
      <div
        ref={ref}
        aria-hidden="true"
        style={{ viewTransitionClass: "above" } as React.CSSProperties}
        className="invisible fixed inset-0 z-[90] flex items-center justify-center border-t-2 border-accent bg-paper text-ink"
      >
        <span data-mark="" className="flex items-center gap-3">
          <Mark className="size-9" />
          <span className="font-heading text-2xl font-semibold leading-none tracking-[-0.01em]">Folio</span>
        </span>
      </div>
      <Suspense fallback={null}>
        <RevealOnRoute />
      </Suspense>
    </>
  );
}

function RevealOnRoute() {
  const pathname = usePathname();
  useEffect(() => {
    if (!covered) return;
    window.scrollTo(0, 0);
    // Two frames: let the new page paint underneath before lifting.
    const id = requestAnimationFrame(() => requestAnimationFrame(() => void revealPage()));
    return () => cancelAnimationFrame(id);
  }, [pathname]);
  return null;
}
