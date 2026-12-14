import { beforeEach, describe, expect, it, vi } from "vitest";
import { finesApi, subscriptionsApi } from "@/lib/api/endpoints";
import type { Fine, FineHistory } from "@/lib/api/types";
import { checkSettled, stripeVerifyRequest } from "./settlement";

const fine = (o: Partial<Fine>) => ({ id: 1, status: "PENDING", paymentId: 7, paymentStatus: "PENDING", ...o }) as Fine;
const paid = (amount: number, paymentId = 7) => ({ paymentId, appliedAmount: amount });

function given(fines: Fine[], histories: Record<number, ReturnType<typeof paid>[]> = {}) {
  vi.spyOn(finesApi, "mine").mockResolvedValue({ content: fines } as never);
  vi.spyOn(finesApi, "myHistory").mockImplementation(async (id) => ({ payments: histories[id] ?? [], refunds: [] }) as unknown as FineHistory);
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(subscriptionsApi, "mine").mockRejectedValue(new Error("not asked for"));
});

describe("checkSettled, for fines", () => {
  it("waits while the payment is on its way", async () => {
    given([fine({})]);
    expect(await checkSettled(7, "fine")).toEqual({ settled: false });
  });

  it("is settled once every fine it covers is paid, and counts only this payment", async () => {
    given([fine({ status: "PAID", paymentStatus: "CONFIRMED" }), fine({ id: 2, status: "PAID", paymentStatus: "CONFIRMED" }), fine({ id: 3, paymentId: 9 })], {
      1: [paid(30), paid(20, 5)],
      2: [paid(45)],
    });
    expect(await checkSettled(7, "fine")).toEqual({ settled: true, kind: "fine", amount: 75, part: false });
  });

  it("is settled by a part payment, which leaves the fine to pay", async () => {
    given([fine({ paymentStatus: "CONFIRMED" })], { 1: [paid(40)] });
    expect(await checkSettled(7, "fine")).toEqual({ settled: true, kind: "fine", amount: 40, part: true });
  });

  it("counts nothing when the fine was settled some other way first", async () => {
    given([fine({ status: "WAIVED", paymentStatus: "CONFIRMED" })], { 1: [paid(0)] });
    expect(await checkSettled(7, "fine")).toEqual({ settled: true, kind: "fine", amount: 0, part: false });
  });

  it("goes by the fine itself when it was paid before payments were kept one by one", async () => {
    given([fine({ status: "PAID", paymentStatus: "CONFIRMED", paidAmount: 35 })]);
    expect(await checkSettled(7, "fine")).toEqual({ settled: true, kind: "fine", amount: 35, part: false });
  });

  it("isn’t settled by a payment that fell through", async () => {
    given([fine({ paymentStatus: "CANCELLED" })]);
    expect(await checkSettled(7, "fine")).toEqual({ settled: false });
  });
});

describe("stripeVerifyRequest", () => {
  const from = (q: string) => new URLSearchParams(q);

  it("uses the session and transaction IDs Stripe sends back", () => {
    expect(stripeVerifyRequest(from("session_id=cs_test_1&transaction_id=TXN-1"))).toEqual({ transactionId: "TXN-1", gatewayReferenceId: "cs_test_1" });
  });
  it("falls back to the transaction this browser started (links made before the address carried it)", () => {
    expect(stripeVerifyRequest(from("session_id=cs_test_1"), "TXN-9")).toEqual({ transactionId: "TXN-9", gatewayReferenceId: "cs_test_1" });
  });
  it("prefers the address over what this browser saved", () => {
    expect(stripeVerifyRequest(from("session_id=cs_1&transaction_id=TXN-1"), "TXN-OLD")?.transactionId).toBe("TXN-1");
  });
  it("can't verify without both", () => {
    expect(stripeVerifyRequest(from("session_id=cs_test_1"))).toBeNull();
    expect(stripeVerifyRequest(from("transaction_id=TXN-1"), "TXN-1")).toBeNull();
    expect(stripeVerifyRequest(from(""), null)).toBeNull();
  });
  it("ignores an address that still has Stripe's placeholder", () => {
    expect(stripeVerifyRequest(from("session_id={CHECKOUT_SESSION_ID}&transaction_id=TXN-1"))).toBeNull();
  });
});
