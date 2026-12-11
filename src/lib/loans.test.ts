import { describe, expect, it } from "vitest";
import { daysUntil, dueLabel, formatMoney, plural } from "./utils";
import { isOpenLoan, loanStatus } from "@/components/library/status";

const now = new Date(2027, 2, 10, 12, 0, 0);
const at = (day: number, hour = 12) => new Date(2027, 2, day, hour).toISOString();

describe("daysUntil", () => {
  it("compares calendar days, not 24-hour blocks", () => {
    expect(daysUntil(at(11, 0), now)).toBe(1);
    expect(daysUntil(at(10, 23), now)).toBe(0);
    expect(daysUntil(at(9, 23), now)).toBe(-1);
  });
});

describe("dueLabel", () => {
  it.each([
    [at(10, 18), "Due today"],
    [at(10, 8), "Due earlier today"],
    [at(11), "Due tomorrow"],
    [at(14), "Due in 4 days"],
    [at(9), "1 day late"],
    [at(3), "7 days late"],
  ])("%s → %s", (iso, label) => expect(dueLabel(iso, now)).toBe(label));
});

describe("formatMoney", () => {
  it("shows paise only when there are some", () => {
    expect(formatMoney(499)).toBe("₹499");
    expect(formatMoney(499.5)).toBe("₹499.50");
    expect(formatMoney(1599)).toBe("₹1,599");
  });
  it("uses the plan's own currency", () => expect(formatMoney(10, "USD")).toBe("$10"));
  it("survives an unknown currency code and missing amounts", () => {
    expect(formatMoney(10, "nope")).toBe("nope 10");
    expect(formatMoney(null)).toBe("—");
  });
});

describe("plural", () => {
  it("agrees with the number", () => {
    expect(plural(1, "day")).toBe("1 day");
    expect(plural(0, "day")).toBe("0 days");
    expect(plural(2, "copy", "copies")).toBe("2 copies");
  });
});

describe("loanStatus", () => {
  it("calls a checked-out loan past its date overdue, even if the status column lags", () => {
    expect(loanStatus({ status: "CHECKED_OUT", overdue: true })).toBe("OVERDUE");
    expect(loanStatus({ status: "CHECKED_OUT", overdue: false })).toBe("CHECKED_OUT");
  });
  it("leaves closed loans alone (a lost book is never 'overdue')", () => {
    expect(loanStatus({ status: "LOST", overdue: true })).toBe("LOST");
    expect(isOpenLoan({ status: "RETURNED" })).toBe(false);
  });
});
