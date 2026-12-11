import { beforeEach, describe, expect, it, vi } from "vitest";
import { finesApi, subscriptionsApi } from "@/lib/api/endpoints";
import type { Fine, FineHistory } from "@/lib/api/types";
import { checkSettled } from "./settlement";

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
