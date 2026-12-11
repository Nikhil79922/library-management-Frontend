"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

/*
 * The theme lives on <html class="dark">, set before paint by the script in the root layout.
 * Icons switch with the `dark:` variant, so the right one is in the server HTML and nothing
 * shifts on hydration; only the accessible label needs JS. Every toggle on the page (sidebar
 * and mobile bar) shares this tiny store, so they stay in sync.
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

export function ThemeToggle({ className }: { className?: string }) {
  const dark = useSyncExternalStore(subscribe, isDark, serverSnapshot);

  const toggle = () => {
    const next = !isDark();
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("donrifa-theme", next ? "dark" : "light");
    } catch {
      /* private mode */
    }
    for (const l of listeners) l();
  };

  const label = dark === null ? "Toggle colour theme" : dark ? "Use light theme" : "Use dark theme";

  return (
    <button
      type="button"
      onClick={toggle}
      className={cn("inline-flex size-9 pointer-coarse:size-11 items-center justify-center rounded-md text-ink-soft transition-colors hover:bg-sunk hover:text-ink", className)}
      aria-label={label}
      title={dark === null ? undefined : dark ? "Light theme" : "Dark theme"}
    >
      <Sun className="hidden size-4 dark:block" aria-hidden="true" />
      <Moon className="size-4 dark:hidden" aria-hidden="true" />
    </button>
  );
}
