import type { AuthResponse, Role, UserResponse } from "@/lib/api/types";

/**
 * In-memory session store.
 *
 * The access token lives only in JS memory (never localStorage), as the backend
 * docs recommend. The refresh token is an HttpOnly cookie the browser holds for us;
 * on page load we exchange it for a fresh access token (see `refreshSession`).
 */

export type SessionStatus = "loading" | "authenticated" | "anonymous";

export interface SessionState {
  status: SessionStatus;
  user: UserResponse | null;
}

let accessToken: string | null = null;
let state: SessionState = { status: "loading", user: null };
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

/* ---------- "Has a session" hint ---------- */

/**
 * The refresh cookie is HttpOnly, so JS can't tell whether one exists. Without a hint every
 * anonymous page load would POST /api/auth/refresh-token just to get a 400 back.
 *
 * This flag holds no secret: it only records that this browser signed in and hasn't signed out
 * since, so a bootstrap refresh is worth trying. The cookie stays the source of truth.
 */
export const SESSION_HINT_KEY = "donrifa-has-session";

export function hasSessionHint(): boolean {
  try {
    return localStorage.getItem(SESSION_HINT_KEY) === "1";
  } catch {
    // Storage blocked (privacy mode, sandboxed iframe): fall back to always trying.
    return true;
  }
}

function writeSessionHint(present: boolean) {
  try {
    if (present) localStorage.setItem(SESSION_HINT_KEY, "1");
    else localStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    /* storage unavailable */
  }
}

export const sessionStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getSnapshot(): SessionState {
    return state;
  },
  getServerSnapshot(): SessionState {
    return SERVER_SNAPSHOT;
  },
};

const SERVER_SNAPSHOT: SessionState = { status: "loading", user: null };

export function getAccessToken() {
  return accessToken;
}

let signedOutOnPurpose = false;
/** Set by an explicit sign-out so route guards send people to plain /login (no ?next=). */
export function markSignedOut() {
  signedOutOnPurpose = true;
}
export function wasSignedOutOnPurpose() {
  return signedOutOnPurpose;
}

export function setSession(auth: Pick<AuthResponse, "accessToken" | "user">) {
  accessToken = auth.accessToken;
  signedOutOnPurpose = false;
  // Keep the snapshot reference stable when nothing visible changed (token-only refreshes),
  // so useSyncExternalStore subscribers don't re-render.
  if (state.status !== "authenticated" || state.user !== auth.user) {
    state = { status: "authenticated", user: auth.user };
    emit();
  }
  writeSessionHint(true);
}

/**
 * End the in-memory session.
 * `keepHint` is for failures that say nothing about the cookie (network error, 5xx):
 * the next page load should try to restore the session again.
 */
export function clearSession(options: { keepHint?: boolean } = {}) {
  accessToken = null;
  if (!options.keepHint) writeSessionHint(false);
  if (state.status !== "anonymous") {
    state = { status: "anonymous", user: null };
    emit();
  }
}

/**
 * Sign this tab out when another tab signs out (the hint is removed there).
 * Returns an unsubscribe function. No-op outside the browser.
 */
export function syncSessionAcrossTabs(onSignedOutElsewhere?: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.storageArea !== localStorage) return;
    // `key === null` means localStorage.clear() in another tab.
    if ((e.key === SESSION_HINT_KEY || e.key === null) && e.newValue !== "1" && state.status === "authenticated") {
      accessToken = null;
      state = { status: "anonymous", user: null };
      emit();
      onSignedOutElsewhere?.();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

/** Every /api/admin/** endpoint requires ROLE_ADMIN, so only administrators see the desk and catalogue tools. */
export function isAdmin(role: Role | undefined | null) {
  return role === "ADMIN";
}

/* ---------- JWT helpers (display only, never trusted for security) ---------- */

interface JwtClaims {
  sub?: string;
  email?: string;
  roles?: string[];
  exp?: number;
}

export function decodeJwt(token: string): JwtClaims | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(decodeURIComponent(escape(json))) as JwtClaims;
  } catch {
    return null;
  }
}

/** Minimal user built from token claims, used only if the profile can't be fetched. */
export function userFromToken(token: string): UserResponse | null {
  const claims = decodeJwt(token);
  if (!claims?.sub) return null;
  const role = (claims.roles?.[0] ?? "USER") as Role;
  return {
    id: null,
    fullName: claims.sub,
    username: claims.sub,
    email: claims.email ?? "",
    phone: null,
    countryCode: null,
    country: null,
    countrySortCode: null,
    emailVerified: null,
    phoneVerified: null,
    enabled: true,
    role,
    createdAt: null,
    updatedAt: null,
  };
}
