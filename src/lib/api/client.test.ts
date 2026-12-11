import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, api, apiRequest, errorMessage, refreshSession } from "./client";
import { clearSession, getAccessToken, sessionStore, setSession } from "@/lib/auth/session";
import type { UserResponse } from "./types";

const user: UserResponse = {
  id: 2,
  fullName: "Alice Reader",
  username: "alice",
  email: "alice@donrifa.test",
  phone: "9000000002",
  countryCode: "+91",
  country: "India",
  countrySortCode: "IN",
  emailVerified: true,
  phoneVerified: true,
  enabled: true,
  role: "USER",
  createdAt: "2026-11-27T10:00:00",
  updatedAt: "2026-11-27T10:00:00",
};

const TS = "2026-11-27T19:31:00";

function json(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });
}
const success = (data: unknown, status = 200) => json(status, { success: true, message: "ok", data, timestamp: TS, status });
const failure = (status: number, message: string, extra: Record<string, unknown> = {}, headers?: Record<string, string>) =>
  json(status, { success: false, message, timestamp: TS, status, path: "/api/x", ...extra }, headers);
const authResponse = (accessToken: string) => success({ accessToken, tokenType: "Bearer", user });

type Call = { url: string; init: RequestInit & { headers: Record<string, string> } };
let calls: Call[];
let handler: (url: string, init: Call["init"]) => Response | Promise<Response>;

beforeEach(() => {
  calls = [];
  handler = () => success(null);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: Call["init"]) => {
      calls.push({ url, init });
      return handler(url, init);
    }),
  );
  // Session code may persist a "signed in before" hint; give it somewhere to go in Node.
  if (typeof globalThis.localStorage === "undefined") {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, String(v)),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
    });
  }
  clearSession();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const isRefresh = (url: string) => url === "/api/auth/refresh-token";

/** Await a request that must fail and return what it threw. */
async function rejection(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (e) {
    return e as ApiError;
  }
  throw new Error("Expected the request to fail");
}

describe("apiRequest: requests", () => {
  it("prefixes /api, unwraps the success envelope and sends cookies same-origin", async () => {
    handler = () => success({ id: 1, title: "Emma" });
    await expect(api("/books/1")).resolves.toEqual({ id: 1, title: "Emma" });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("/api/books/1");
    expect(calls[0].init.method).toBe("GET");
    expect(calls[0].init.credentials).toBe("same-origin");
    expect(calls[0].init.headers.Accept).toBe("application/json");
    expect(calls[0].init.headers["Content-Type"]).toBeUndefined();
    expect(calls[0].init.body).toBeUndefined();
  });

  it("returns the whole envelope from apiRequest", async () => {
    handler = () => success(null);
    const res = await apiRequest<null>("/auth/forgot-password", { method: "POST", body: { email: "a@b.c" }, auth: false });
    expect(res).toMatchObject({ success: true, data: null, status: 200 });
  });

  it("builds query strings and drops empty values", async () => {
    await api("/books/search", {
      query: { searchTerm: "austen & co", genreId: undefined, author: null, title: "", active: false, page: 0, sort: "title,asc" },
    });
    expect(calls[0].url).toBe("/api/books/search?searchTerm=austen+%26+co&active=false&page=0&sort=title%2Casc");
  });

  it("omits the query string when every value is empty", async () => {
    await api("/genres", { query: { searchTerm: "", page: undefined } });
    expect(calls[0].url).toBe("/api/genres");
  });

  it("sends JSON bodies with the bearer token", async () => {
    setSession({ accessToken: "tok-1", user });
    await api("/books", { method: "POST", body: { title: "Emma" } });
    expect(calls[0].init.headers.Authorization).toBe("Bearer tok-1");
    expect(calls[0].init.headers["Content-Type"]).toBe("application/json");
    expect(calls[0].init.body).toBe(JSON.stringify({ title: "Emma" }));
  });

  it("never sends the token when auth is false", async () => {
    setSession({ accessToken: "tok-1", user });
    await api("/auth/login", { method: "POST", body: { usernameOrEmail: "alice", password: "x" }, auth: false });
    expect(calls[0].init.headers.Authorization).toBeUndefined();
  });
});

describe("apiRequest: error responses", () => {
  it("maps 400 fieldsErrors (ValidationResponse) onto ApiError.fieldErrors", async () => {
    handler = () => failure(400, "Validation failed", { fieldsErrors: { isbn: "ISBN must be valid", availableCopiesValid: "Too many" } });
    const err = await rejection(api("/books", { method: "POST", body: {} }));
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ name: "ApiError", status: 400, message: "Validation failed", retryAfter: null });
    expect(err.fieldErrors).toEqual({ isbn: "ISBN must be valid", availableCopiesValid: "Too many" });
  });

  it("keeps the server message for plain 400, 403, 404 and 409 errors", async () => {
    const cases: Array<[number, string]> = [
      [400, "Book already exists"],
      [403, "Please complete your email and phone verification before logging in."],
      [404, "Book not found with id: 999"],
      [409, "Database constraint violation on fields: [code]. Please verify the submitted data."],
    ];
    for (const [status, message] of cases) {
      handler = () => failure(status, message);
      const err = await rejection(api("/x"));
      expect(err).toMatchObject({ status, message, fieldErrors: {} });
    }
  });

  it("turns 429 + Retry-After into a countdown message", async () => {
    handler = () => failure(429, "Rate limit exceeded. Please try again later.", {}, { "Retry-After": "30" });
    const err = await rejection(api("/auth/otp/login/email/send", { method: "POST", auth: false }));
    expect(err).toMatchObject({ status: 429, retryAfter: 30, message: "Too many attempts. Try again in 30 seconds." });

    handler = () => failure(429, "Rate limit exceeded. Please try again later.", {}, { "Retry-After": "1" });
    expect((await rejection(api("/x"))).message).toBe("Too many attempts. Try again in 1 second.");
  });

  it("falls back to the body message for 429 without a usable Retry-After", async () => {
    handler = () => failure(429, "Rate limit exceeded. Please try again later.", {}, { "Retry-After": "soon" });
    expect(await rejection(api("/x"))).toMatchObject({
      status: 429,
      retryAfter: null,
      message: "Rate limit exceeded. Please try again later.",
    });
  });

  it("explains 5xx responses that aren't JSON (proxy or gateway failures)", async () => {
    handler = () => new Response("<html>Bad gateway</html>", { status: 502, headers: { "Content-Type": "text/html" } });
    expect(await rejection(api("/x"))).toMatchObject({
      status: 502,
      message: "The library service is unavailable right now. Try again in a moment.",
    });
  });

  it("keeps the backend's generic 500 message when there is one", async () => {
    handler = () => failure(500, "Something went wrong, Please try after some time");
    expect((await rejection(api("/x"))).message).toBe("Something went wrong, Please try after some time");
  });

  it("describes other non-JSON errors by status", async () => {
    handler = () => new Response("", { status: 418 });
    expect((await rejection(api("/x"))).message).toBe("Request failed (418).");
  });

  it("reports network failures as status 0", async () => {
    handler = () => Promise.reject(new TypeError("Failed to fetch"));
    expect(await rejection(api("/x"))).toMatchObject({
      name: "ApiError",
      status: 0,
      message: "Can't reach the library service. Check your connection and try again.",
    });
  });

  it("rethrows aborts untouched so React Query can cancel quietly", async () => {
    handler = () => Promise.reject(new DOMException("The operation was aborted.", "AbortError"));
    const err = await rejection(api("/books/search"));
    expect(err).not.toBeInstanceOf(ApiError);
    expect(err.name).toBe("AbortError");
  });
});

describe("apiRequest: 401 refresh and retry", () => {
  it("refreshes once and retries with the new access token", async () => {
    setSession({ accessToken: "expired", user });
    handler = (url, init) => {
      if (isRefresh(url)) return authResponse("fresh");
      return init.headers.Authorization === "Bearer fresh" ? success({ id: 1 }) : failure(401, "Authentication is required");
    };
    await expect(api("/books/1")).resolves.toEqual({ id: 1 });
    expect(calls.map((c) => c.url)).toEqual(["/api/books/1", "/api/auth/refresh-token", "/api/books/1"]);
    expect(calls[1].init).toMatchObject({ method: "POST", credentials: "same-origin" });
    expect(getAccessToken()).toBe("fresh");
    expect(sessionStore.getSnapshot()).toMatchObject({ status: "authenticated", user: { username: "alice" } });
  });

  it("signs out locally and surfaces the 401 when the refresh cookie is rejected", async () => {
    setSession({ accessToken: "expired", user });
    handler = (url) =>
      isRefresh(url) ? failure(400, "Refresh token has been revoked") : failure(401, "Authentication is required or the access token is invalid or expired");
    const err = await rejection(api("/books/1"));
    expect(err).toMatchObject({ status: 401, message: "Authentication is required or the access token is invalid or expired" });
    expect(getAccessToken()).toBeNull();
    expect(sessionStore.getSnapshot()).toEqual(expect.objectContaining({ status: "anonymous", user: null }));
    expect(calls).toHaveLength(2);
  });

  it("does not loop when the retried request is still unauthorised", async () => {
    setSession({ accessToken: "expired", user });
    handler = (url) => (isRefresh(url) ? authResponse("fresh") : failure(401, "Authentication is required"));
    await expect(api("/books/1")).rejects.toMatchObject({ status: 401 });
    expect(calls).toHaveLength(3);
  });

  it("shares one refresh between concurrent 401s (the backend rotates refresh tokens)", async () => {
    setSession({ accessToken: "expired", user });
    let refreshes = 0;
    handler = async (url, init) => {
      if (isRefresh(url)) {
        refreshes += 1;
        await new Promise((r) => setTimeout(r, 10));
        return authResponse("fresh");
      }
      return init.headers.Authorization === "Bearer fresh" ? success(url) : failure(401, "Authentication is required");
    };
    const results = await Promise.all([api("/books/1"), api("/books/2"), api("/genres/count/active")]);
    expect(results).toEqual(["/api/books/1", "/api/books/2", "/api/genres/count/active"]);
    expect(refreshes).toBe(1);
  });

  it("never refreshes for unauthenticated endpoints such as login", async () => {
    handler = () => failure(401, "Invalid username/email or password");
    const err = await rejection(api("/auth/login", { method: "POST", body: {}, auth: false }));
    expect(err).toMatchObject({ status: 401, message: "Invalid username/email or password" });
    expect(calls).toHaveLength(1);
  });
});

describe("refreshSession", () => {
  it("stores the new token and profile on success", async () => {
    handler = () => authResponse("from-cookie");
    await expect(refreshSession()).resolves.toBe(true);
    expect(getAccessToken()).toBe("from-cookie");
    expect(sessionStore.getSnapshot().user?.email).toBe("alice@donrifa.test");
  });

  it("ends the session when there is no valid cookie (the real backend answers 500 when it is missing)", async () => {
    setSession({ accessToken: "old", user });
    handler = () => failure(500, "Something went wrong, Please try after some time");
    await expect(refreshSession()).resolves.toBe(false);
    expect(getAccessToken()).toBeNull();
    expect(sessionStore.getSnapshot().status).toBe("anonymous");
  });

  it("ends the session when the network is down", async () => {
    setSession({ accessToken: "old", user });
    handler = () => Promise.reject(new TypeError("Failed to fetch"));
    await expect(refreshSession()).resolves.toBe(false);
    expect(sessionStore.getSnapshot().status).toBe("anonymous");
  });
});

describe("errorMessage", () => {
  it("prefers ApiError and Error messages, then the fallback", () => {
    expect(errorMessage(new ApiError(409, "Conflict here"))).toBe("Conflict here");
    expect(errorMessage(new Error("Plain"))).toBe("Plain");
    expect(errorMessage(new Error(""))).toBe("Something went wrong. Try again.");
    expect(errorMessage("weird", "Fallback")).toBe("Fallback");
  });
});
