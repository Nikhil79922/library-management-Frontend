import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetMonitoringForTests,
  addBreadcrumb,
  buildReport,
  pathOnly,
  reportError,
  scrub,
  setReporter,
  type ErrorReport,
} from "./monitoring";

beforeEach(() => __resetMonitoringForTests());
afterEach(() => vi.restoreAllMocks());

describe("scrub", () => {
  it("removes JWTs and bearer tokens", () => {
    const jwt = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJhbGljZSJ9.c2lnbmF0dXJl";
    expect(scrub(`failed with ${jwt}`)).toBe("failed with [redacted-jwt]");
    expect(scrub("Authorization: Bearer abc.def-ghi")).toBe("Authorization: Bearer [redacted]");
  });

  it("removes token, password and OTP values in key=value and JSON forms", () => {
    expect(scrub("/reset-password?token=abc123XYZ&x=1")).toBe("/reset-password?token=[redacted]&x=1");
    expect(scrub('{"password":"hunter22","otp":"123456"}')).toBe('{"password":"[redacted]","otp":"[redacted]"}');
    expect(scrub("accessToken=eyJxx")).toBe("accessToken=[redacted]");
  });

  it("removes email addresses and standalone 6-digit codes", () => {
    expect(scrub("No account for alice@donrifa.test")).toBe("No account for [email]");
    expect(scrub("Code 123456 rejected")).toBe("Code [redacted-code] rejected");
  });

  it("leaves ISBNs and other long numbers alone", () => {
    expect(scrub("Book not found with ISBN: 9780141439518")).toBe("Book not found with ISBN: 9780141439518");
  });

  it("truncates very long text", () => {
    expect(scrub("x".repeat(5000))).toHaveLength(2000);
  });
});

describe("pathOnly", () => {
  it("drops query strings and hashes", () => {
    expect(pathOnly("/reset-password?token=secret")).toBe("/reset-password");
    expect(pathOnly("http://localhost:3100/oauth2/callback#accessToken=abc")).toBe("/oauth2/callback");
    expect(pathOnly("/books/1")).toBe("/books/1");
  });
});

describe("buildReport", () => {
  it("normalises an Error with digest and status", () => {
    const err = Object.assign(new Error("Book not found with id: 9"), { digest: "abc123", status: 404 });
    const report = buildReport(err, { source: "test" })!;
    expect(report).toMatchObject({
      severity: "error",
      source: "test",
      name: "Error",
      message: "Book not found with id: 9",
      digest: "abc123",
      status: 404,
    });
    expect(report.stack).toContain("Book not found");
    expect(report.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("accepts thrown strings and plain objects", () => {
    expect(buildReport("boom", { source: "t" })).toMatchObject({ name: "Error", message: "boom" });
    expect(buildReport({ id: 7 }, { source: "t" })).toMatchObject({ name: "NonErrorThrown", message: '{"id":7}' });
    // "code" is treated as sensitive (OAuth authorization codes, OTPs).
    expect(buildReport({ code: 7 }, { source: "t" })?.message).toBe('{"code":[redacted]}');
  });

  it("ignores aborts, Next.js control-flow errors and ResizeObserver noise", () => {
    expect(buildReport(new DOMException("aborted", "AbortError"), { source: "t" })).toBeNull();
    expect(buildReport(Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/login;307;" }), { source: "t" })).toBeNull();
    expect(buildReport(new Error("ResizeObserver loop completed with undelivered notifications."), { source: "t" })).toBeNull();
  });

  it("keeps only safe, primitive context values", () => {
    const report = buildReport(new Error("x"), {
      source: "t",
      context: { route: "/books/1", line: 3, ok: true, password: "pw", refreshToken: "rt", otpCode: "1", nested: { a: 1 } },
    })!;
    expect(report.context).toEqual({ route: "/books/1", line: 3, ok: true });
  });

  it("attaches the most recent breadcrumbs", () => {
    for (let i = 0; i < 25; i++) addBreadcrumb("navigation", `push /books/${i}`);
    const report = buildReport(new Error("x"), { source: "t" })!;
    expect(report.breadcrumbs).toHaveLength(10);
    expect(report.breadcrumbs.at(-1)?.message).toBe("push /books/24");
  });
});

describe("reportError", () => {
  it("sends reports to the registered transport", () => {
    const sent: ErrorReport[] = [];
    setReporter((r) => sent.push(r));
    reportError(new Error("first"), { source: "a" });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ source: "a", message: "first" });
  });

  it("collapses identical reports fired in quick succession", () => {
    const sent: ErrorReport[] = [];
    setReporter((r) => sent.push(r));
    for (let i = 0; i < 5; i++) reportError(new Error("loop"), { source: "a" });
    reportError(new Error("loop"), { source: "b" });
    expect(sent.map((r) => r.source)).toEqual(["a", "b"]);
  });

  it("logs to the console by default, without leaking secrets", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    reportError(new Error("Invalid OTP 654321 for bob@x.io"), { source: "default" });
    expect(spy).toHaveBeenCalledTimes(1);
    const [prefix, report] = spy.mock.calls[0] as [string, ErrorReport];
    expect(prefix).toBe("[donrifa:monitoring]");
    expect(report.message).toBe("Invalid OTP [redacted-code] for [email]");
  });

  it("uses console.warn for warnings", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    reportError(new Error("slow"), { source: "w", severity: "warning" });
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("never throws, even if the transport does", () => {
    setReporter(() => {
      throw new Error("transport down");
    });
    expect(() => reportError(new Error("x"), { source: "t" })).not.toThrow();
  });
});
