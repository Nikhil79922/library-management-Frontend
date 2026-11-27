/**
 * Runs once in the browser after the HTML loads and before React hydrates.
 * Catches errors that no error boundary sees (event handlers, timers, promises)
 * and records navigations as breadcrumbs for later error reports.
 *
 * To forward reports to a real service, call `setReporter(...)` from
 * `@/lib/monitoring` here, before `initMonitoring()`.
 */
import { addBreadcrumb, initMonitoring, pathOnly } from "@/lib/monitoring";

try {
  initMonitoring();
} catch {
  /* Instrumentation must never block the app from starting. */
}

export function onRouterTransitionStart(url: string, navigationType: "push" | "replace" | "traverse") {
  // Path only: query strings can carry reset tokens or email addresses.
  addBreadcrumb("navigation", `${navigationType} ${pathOnly(url)}`);
}
