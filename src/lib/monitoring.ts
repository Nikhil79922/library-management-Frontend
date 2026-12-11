/**
 * Lightweight client-side error reporting.
 *
 * Error boundaries and the global `error` / `unhandledrejection` listeners (see
 * `src/instrumentation-client.ts`) funnel everything through `reportError`, which
 * writes one structured console entry per problem.
 *
 * HOOK POINT: to send reports to a real service (Sentry, Datadog, an internal
 * endpoint…), call `setReporter(transport)` once at start-up, e.g. in
 * `instrumentation-client.ts`. Nothing in this module makes network calls.
 *
 * Privacy: a report never carries request bodies, headers, cookies, tokens,
 * passwords or one-time codes. Locations are reduced to their path (query strings
 * and hashes can hold reset tokens, OAuth access tokens or email addresses), free
 * text is scrubbed of anything that looks like a JWT, bearer token, OTP or email
 * address, and context keys that sound sensitive are dropped.
 */

export type Severity = "error" | "warning" | "info";

type ContextValue = string | number | boolean | null;

export interface Breadcrumb {
  category: string;
  message: string;
  timestamp: string;
}

export interface ErrorReport {
  severity: Severity;
  /** Where the problem was caught, e.g. "app-error-boundary" or "unhandledrejection". */
  source: string;
  name: string;
  message: string;
  /** Next.js error digest, matching the server log entry for server-side errors. */
  digest?: string;
  /** HTTP status for API errors. */
  status?: number;
  stack?: string;
  /** Path only: no query string, no hash. */
  path?: string;
  timestamp: string;
  context?: Record<string, ContextValue>;
  breadcrumbs: Breadcrumb[];
}

export type Reporter = (report: ErrorReport) => void;

export interface ReportOptions {
  source: string;
  severity?: Severity;
  context?: Record<string, unknown>;
}

const PREFIX = "[donrifa:monitoring]";
const MAX_BREADCRUMBS = 20;
const MAX_TEXT = 2000;
const DEDUPE_WINDOW_MS = 3000;

const consoleReporter: Reporter = (report) => {
  const log = report.severity === "error" ? console.error : report.severity === "warning" ? console.warn : console.info;
  log(PREFIX, report);
};

let reporter: Reporter = consoleReporter;
const breadcrumbs: Breadcrumb[] = [];
const recent = new Map<string, number>();

/** Replace the console transport with a real one. Pass `null` to restore the default. */
export function setReporter(next: Reporter | null) {
  reporter = next ?? consoleReporter;
}

/* ---------------- Scrubbing ---------------- */

const SENSITIVE_KEY = /pass(word)?|token|secret|otp|code|authorization|cookie|session|credential/i;

/** Remove secrets and personal data from free text. */
export function scrub(text: string): string {
  return text
    .slice(0, MAX_TEXT)
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]*/g, "[redacted-jwt]")
    .replace(/\bBearer\s+[\w.~+/-]+=*/gi, "Bearer [redacted]")
    .replace(/((?:access|refresh)?_?token|password|newPassword|otp|code)(["']?\s*[:=]\s*["']?)[^\s"'&,}]+/gi, "$1$2[redacted]")
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email]")
    .replace(/(^|[^\d])\d{6}(?!\d)/g, "$1[redacted-code]");
}

/** Reduce any URL or path to its pathname: query strings and hashes can carry tokens. */
export function pathOnly(url: string): string {
  try {
    return new URL(url, "http://local.invalid").pathname;
  } catch {
    return url.split(/[?#]/)[0] ?? "";
  }
}

function cleanContext(context?: Record<string, unknown>): Record<string, ContextValue> | undefined {
  if (!context) return undefined;
  const out: Record<string, ContextValue> = {};
  for (const [key, value] of Object.entries(context)) {
    if (SENSITIVE_KEY.test(key)) continue;
    if (value === null || typeof value === "number" || typeof value === "boolean") out[key] = value;
    else if (typeof value === "string") out[key] = scrub(value);
  }
  return Object.keys(out).length ? out : undefined;
}

/* ---------------- Normalising thrown values ---------------- */

interface Normalised {
  name: string;
  message: string;
  stack?: string;
  digest?: string;
  status?: number;
}

function normalise(error: unknown): Normalised {
  if (error instanceof Error) {
    const extra = error as Error & { digest?: unknown; status?: unknown };
    return {
      name: error.name || "Error",
      message: scrub(error.message || ""),
      stack: error.stack ? scrub(error.stack) : undefined,
      digest: typeof extra.digest === "string" ? extra.digest : undefined,
      status: typeof extra.status === "number" ? extra.status : undefined,
    };
  }
  if (typeof error === "string") return { name: "Error", message: scrub(error) };
  try {
    return { name: "NonErrorThrown", message: scrub(JSON.stringify(error) ?? String(error)) };
  } catch {
    return { name: "NonErrorThrown", message: String(error) };
  }
}

/** Errors that are expected control flow or browser noise, not bugs. */
function isIgnorable(n: Normalised): boolean {
  if (n.name === "AbortError") return true;
  if (n.digest?.startsWith("NEXT_")) return true; // redirect() / notFound() control flow
  return /ResizeObserver loop (limit exceeded|completed with undelivered notifications)/.test(n.message);
}

/* ---------------- Public API ---------------- */

export function addBreadcrumb(category: string, message: string) {
  breadcrumbs.push({ category, message: scrub(message), timestamp: new Date().toISOString() });
  if (breadcrumbs.length > MAX_BREADCRUMBS) breadcrumbs.shift();
}

/** Build the report without sending it (exported for tests). */
export function buildReport(error: unknown, options: ReportOptions): ErrorReport | null {
  const n = normalise(error);
  if (isIgnorable(n)) return null;
  return {
    severity: options.severity ?? "error",
    source: options.source,
    name: n.name,
    message: n.message,
    digest: n.digest,
    status: n.status,
    stack: n.stack,
    path: typeof window !== "undefined" ? window.location.pathname : undefined,
    timestamp: new Date().toISOString(),
    context: cleanContext(options.context),
    breadcrumbs: breadcrumbs.slice(-10),
  };
}

/**
 * Report a caught or uncaught error. Safe to call anywhere: it never throws, and
 * identical reports within a few seconds are collapsed (render loops, retries).
 */
export function reportError(error: unknown, options: ReportOptions) {
  try {
    const report = buildReport(error, options);
    if (!report) return;
    const fingerprint = `${report.source}|${report.name}|${report.message}|${report.digest ?? ""}`;
    const now = Date.now();
    const last = recent.get(fingerprint);
    if (last !== undefined && now - last < DEDUPE_WINDOW_MS) return;
    recent.set(fingerprint, now);
    if (recent.size > 100) recent.delete(recent.keys().next().value!);
    reporter(report);
  } catch {
    /* Monitoring must never break the app. */
  }
}

let initialised = false;

/** Register global listeners for errors nothing else caught. Idempotent. */
export function initMonitoring() {
  if (initialised || typeof window === "undefined") return;
  initialised = true;

  window.addEventListener("error", (event) => {
    // Resource load failures (img/script) bubble here without an Error object.
    if (!event.error && !event.message) return;
    reportError(event.error ?? event.message, {
      source: "window.onerror",
      context: event.filename ? { file: pathOnly(event.filename), line: event.lineno, column: event.colno } : undefined,
    });
  });

  window.addEventListener("unhandledrejection", (event) => {
    reportError(event.reason, { source: "unhandledrejection" });
  });
}

/** For tests only. */
export function __resetMonitoringForTests() {
  reporter = consoleReporter;
  breadcrumbs.length = 0;
  recent.clear();
  initialised = false;
}
