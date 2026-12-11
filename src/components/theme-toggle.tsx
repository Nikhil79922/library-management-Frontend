"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

/*
 * The theme lives on <html class="dark">, set before paint by the script in the root layout.
 * Icons switch with the `dark:` variant, so the right one is in the server HTML and nothing
 * shifts on hydration; only the accessible label needs JS. Every toggle on the page shares this
 * tiny store, so they stay in sync.
 */
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const isDark = () => document.documentElement.classList.contains("dark");
const serverSnapshot = () => null;

function apply(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
  // The phone's own status bar follows the page.
  for (const meta of document.querySelectorAll<HTMLMetaElement>("meta[name=theme-color]")) meta.content = dark ? "#0a0a09" : "#f4f3ef";
  try {
    localStorage.setItem("donrifa-theme", dark ? "dark" : "light");
  } catch {
    /* private mode */
  }
  for (const l of listeners) l();
}

/** Switches theme, opening the new one as a circle from the button where the browser can. */
function switchTheme(button: HTMLElement) {
  const next = !isDark();
  const root = document.documentElement;
  if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return apply(next);
  const r = button.getBoundingClientRect();
  root.style.setProperty("--tx", `${r.left + r.width / 2}px`);
  root.style.setProperty("--ty", `${r.top + r.height / 2}px`);
  root.classList.add("theme-reveal");
  const done = () => root.classList.remove("theme-reveal");
  document.startViewTransition(() => apply(next)).finished.then(done, done);
}

export function ThemeToggle({ className }: { className?: string }) {
  const dark = useSyncExternalStore(subscribe, isDark, serverSnapshot);
  const label = dark === null ? "Toggle colour theme" : dark ? "Use light theme" : "Use dark theme";

  return (
    <button
      type="button"
      onClick={(e) => switchTheme(e.currentTarget)}
      className={cn("inline-flex size-9 pointer-coarse:size-11 items-center justify-center rounded-md text-ink-soft transition-[background-color,color,scale] duration-200 hover:bg-sunk hover:text-ink active:scale-90", className)}
      aria-label={label}
      title={dark === null ? undefined : dark ? "Light theme" : "Dark theme"}
    >
      <Sun className="hidden size-4 dark:block" aria-hidden="true" />
      <Moon className="size-4 dark:hidden" aria-hidden="true" />
    </button>
  );
}
