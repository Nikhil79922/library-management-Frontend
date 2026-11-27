import type { AuthResponse, ErrorBody, SuccessResponse } from "./types";
import { clearSession, getAccessToken, setSession } from "@/lib/auth/session";

export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors: Record<string, string>;
  readonly retryAfter: number | null;

  constructor(status: number, message: string, fieldErrors: Record<string, string> = {}, retryAfter: number | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.retryAfter = retryAfter;
  }
}

type QueryValue = string | number | boolean | null | undefined;

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Record<string, QueryValue>;
  /** Attach the bearer token and refresh it on 401. Default: true. */
  auth?: boolean;
  signal?: AbortSignal;
}

function buildUrl(path: string, query?: Record<string, QueryValue>) {
  const url = `/api${path}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

async function toApiError(res: Response): Promise<ApiError> {
  const retryAfterHeader = res.headers.get("Retry-After");
  const retryAfter = retryAfterHeader ? Number(retryAfterHeader) || null : null;
  let body: Partial<ErrorBody> | null = null;
  try {
    body = (await res.json()) as Partial<ErrorBody>;
  } catch {
    /* non-JSON error (e.g. proxy failure) */
  }

  let message = body?.message;
  if (!message) {
    if (res.status === 429) message = "Too many requests.";
    else if (res.status >= 500) message = "The library service is unavailable right now. Try again in a moment.";
    else message = `Request failed (${res.status}).`;
  }
  if (res.status === 429 && retryAfter) {
    message = `Too many attempts. Try again in ${retryAfter} second${retryAfter === 1 ? "" : "s"}.`;
  }
  return new ApiError(res.status, message, body?.fieldsErrors ?? {}, retryAfter);
}

/* ---------------- Refresh-token rotation ---------------- */

let refreshInFlight: Promise<boolean> | null = null;

async function doRefresh(): Promise<boolean> {
  try {
    const res = await fetch("/api/auth/refresh-token", {
      method: "POST",
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) {
      // 4xx: the cookie is missing, expired or revoked, so forget the "has a session" hint.
      // 5xx / 429: the service is unhappy, not the cookie; try again on the next page load.
      clearSession({ keepHint: res.status >= 500 || res.status === 429 });
      return false;
    }
    const json = (await res.json()) as SuccessResponse<AuthResponse>;
    setSession(json.data);
    return true;
  } catch {
    // Network failure: says nothing about the cookie.
    clearSession({ keepHint: true });
    return false;
  }
}

/**
 * Exchange the HttpOnly refresh cookie for a new access token.
 *
 * The backend rotates (revokes) the refresh token on every use, so concurrent
 * refreshes would invalidate each other. We dedupe within the tab and, where
 * supported, serialise across tabs with the Web Locks API.
 */
export function refreshSession(): Promise<boolean> {
  if (!refreshInFlight) {
    const run = () => doRefresh();
    const locked: Promise<boolean> =
      typeof navigator !== "undefined" && "locks" in navigator
        ? navigator.locks.request("lms-refresh-token", run).then((r) => r)
        : run();
    refreshInFlight = locked.finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight!;
}

/* ---------------- Core request ---------------- */

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<SuccessResponse<T>> {
  const { method = "GET", body, query, auth = true, signal } = options;

  const send = () => {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const token = auth ? getAccessToken() : null;
    if (token) headers.Authorization = `Bearer ${token}`;
    return fetch(buildUrl(path, query), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: "same-origin",
      signal,
    });
  };

  // A request issued while the session is being restored would go out without a token,
  // come back 401 and trigger a second refresh (rotating the cookie twice). Wait instead.
  if (auth && !getAccessToken() && refreshInFlight) await refreshInFlight;

  let res: Response;
  try {
    res = await send();
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new ApiError(0, "Can't reach the library service. Check your connection and try again.");
  }

  if (res.status === 401 && auth) {
    const refreshed = await refreshSession();
    if (refreshed) res = await send();
  }

  if (!res.ok) throw await toApiError(res);
  return (await res.json()) as SuccessResponse<T>;
}

/** Convenience wrapper returning only `data`. */
export async function api<T>(path: string, options?: RequestOptions): Promise<T> {
  return (await apiRequest<T>(path, options)).data;
}

export function errorMessage(err: unknown, fallback = "Something went wrong. Try again."): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
