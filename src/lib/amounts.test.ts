import { describe, expect, it } from "vitest";
import { chargeProblem, moneyKept, partPaymentProblem, payingOnline, refundable } from "./amounts";

describe("chargeProblem", () => {
  it.each([
    ["", "Amount is required"],
    ["abc", "Use numbers only, for example 250 or 249.50"],
    ["1.234", "Use at most 8 digits and 2 decimals"],
    ["0", "Amount must be greater than 0"],
    ["100.01", "Amount can’t be more than ₹100"],
  ])("refuses %j", (value, problem) => expect(chargeProblem(value, "Amount", 100)).toBe(problem));
  it.each(["100", "0.01", " 99.99 "])("takes %j", (value) => expect(chargeProblem(value, "Amount", 100)).toBeNull());
  it("has no limit unless given one", () => expect(chargeProblem("99999999", "Amount")).toBeNull());
});

describe("partPaymentProblem", () => {
  it("takes a part, or all of it", () => {
    expect(partPaymentProblem("50", 100)).toBeNull();
    expect(partPaymentProblem("99", 100)).toBeNull();
    expect(partPaymentProblem("100", 100)).toBeNull();
  });
  it("leaves neither a part nor a rest under ₹1", () => {
    expect(partPaymentProblem("0.50", 100)).toBe("Pay at least ₹1");
    expect(partPaymentProblem("99.50", 100)).toBe("Leave at least ₹1 to pay, or pay it all");
  });
  it("never takes more than is owed", () => expect(partPaymentProblem("101", 100)).toMatch(/can’t be more than ₹100/));
});

describe("refundable", () => {
  it("is what was paid and not yet given back, to the paisa", () => {
    expect(refundable({ status: "PAID", paidAmount: 0.3, refundedAmount: 0.1 })).toBe(0.2);
    expect(refundable({ status: "WAIVED", paidAmount: 50, refundedAmount: 50 })).toBe(0);
  });
  it("is nothing while the fine is still owed, though the library holds the money", () => {
    const fine = { status: "PENDING", paidAmount: 50, refundedAmount: 0 } as const;
    expect(refundable(fine)).toBe(0);
    expect(moneyKept(fine)).toBe(50);
  });
});

describe("payingOnline", () => {
  it("is only while a payment is on its way", () => {
    expect(payingOnline({ status: "PENDING", paymentStatus: "PROCESSING" })).toBe(true);
    expect(payingOnline({ status: "PENDING", paymentStatus: "CANCELLED" })).toBe(false);
    expect(payingOnline({ status: "PENDING", paymentStatus: null })).toBe(false);
    expect(payingOnline({ status: "PAID", paymentStatus: "PENDING" })).toBe(false);
  });
});
