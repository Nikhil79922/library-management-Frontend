import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cn,
  formatDate,
  formatNumber,
  formatPrice,
  formatYear,
  greeting,
  initials,
  maskEmail,
  safeNext,
  todayIso,
} from "./utils";

describe("safeNext", () => {
  it.each(["/books", "/books/12/edit", "/books?q=austen&page=2", "/genres#fiction"])("keeps same-origin path %j", (next) => {
    expect(safeNext(next)).toBe(next);
  });

  it.each([
    [null],
    [undefined],
    [""],
    ["books"],
    ["https://evil.test/phish"],
    ["javascript:alert(1)"],
    ["//evil.test"],
    ["/\\evil.test"],
  ])("falls back for %j", (next) => {
    expect(safeNext(next)).toBe("/dashboard");
  });

  it("uses the given fallback", () => {
    expect(safeNext("//evil.test", "/books")).toBe("/books");
  });

  // Browsers drop tabs and newlines while parsing URLs, so "/\t/evil.test" becomes
  // the protocol-relative "//evil.test" and router.replace() leaves the site.
  // Reproduced end to end: /login?next=%2F%09%2Flocalhost%3A8081%2Fpwned lands on another origin.
  // REMOVE `.fails` once the proposed utils.ts fix is applied (see the QA report).
  it.each(["/\t/evil.test", "/\n/evil.test", "/\r/evil.test", "/\t\\evil.test"])(
    "rejects %j, which a browser resolves to another origin",
    (next) => {
      expect(safeNext(next)).toBe("/dashboard");
    },
  );
});

describe("formatDate / formatYear", () => {
  it("formats a LocalDate without a timezone day-shift", () => {
    expect(formatDate("2024-05-01")).toBe("May 1, 2024");
    expect(formatDate("2002-12-31")).toBe("Dec 31, 2002");
    expect(formatYear("2002-12-31")).toBe("2002");
  });

  it("formats a LocalDateTime", () => {
    expect(formatDate("2026-11-27T19:31:00")).toBe("Nov 27, 2026");
  });

  it("returns placeholders for missing or invalid values", () => {
    expect(formatDate(null)).toBe("—");
    expect(formatDate(undefined)).toBe("—");
    expect(formatDate("")).toBe("—");
    expect(formatDate("not a date")).toBe("—");
    expect(formatYear(null)).toBe("");
    expect(formatYear("nope")).toBe("");
  });
});

describe("formatNumber / formatPrice", () => {
  it("groups thousands", () => {
    expect(formatNumber(1234567)).toBe("1,234,567");
    expect(formatNumber(0)).toBe("0");
  });

  it("always shows two decimals for prices", () => {
    expect(formatPrice(12.5)).toBe("12.50");
    expect(formatPrice(9.999)).toBe("10.00");
    expect(formatPrice(1234.5)).toBe("1,234.50");
  });

  it("shows a dash for missing values", () => {
    expect(formatNumber(null)).toBe("—");
    expect(formatPrice(undefined)).toBe("—");
  });
});

describe("todayIso", () => {
  afterEach(() => vi.useRealTimers());

  it("uses the local calendar date, zero-padded", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 5, 23, 59, 0));
    expect(todayIso()).toBe("2026-01-05");
  });
});

describe("initials", () => {
  it("takes the first letter of the first two words", () => {
    expect(initials("Alice Reader")).toBe("AR");
    expect(initials("ada lovelace byron")).toBe("AL");
    expect(initials("  Plato  ")).toBe("P");
    expect(initials("")).toBe("");
  });
});

describe("maskEmail", () => {
  it("keeps the first two characters and the domain", () => {
    expect(maskEmail("alice@donrifa.test")).toBe("al•••@donrifa.test");
    expect(maskEmail("a@donrifa.test")).toBe("a•@donrifa.test");
  });

  it("returns non-addresses unchanged", () => {
    expect(maskEmail("not-an-email")).toBe("not-an-email");
  });
});

describe("greeting", () => {
  it.each([
    [0, "Good morning"],
    [11, "Good morning"],
    [12, "Good afternoon"],
    [17, "Good afternoon"],
    [18, "Good evening"],
    [23, "Good evening"],
  ])("at %i:00 says %s", (hour, text) => {
    expect(greeting(new Date(2026, 10, 27, hour, 30))).toBe(text);
  });
});

describe("cn", () => {
  it("merges conflicting Tailwind classes, last one wins", () => {
    expect(cn("px-2 text-sm", false && "hidden", "px-4")).toBe("text-sm px-4");
  });
});
