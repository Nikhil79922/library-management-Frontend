import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { allPages, booksApi, finesApi, genresApi, loansApi, paymentsApi, plansApi, subscriptionsApi, usersApi } from "./endpoints";
import { clearSession, setSession } from "@/lib/auth/session";
import type { UserResponse } from "./types";

/** Guards the request shapes against the Spring controllers. */
let calls: Array<{ method: string; url: string; body: unknown; auth: string | undefined }>;

beforeEach(() => {
  calls = [];
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit & { headers: Record<string, string> }) => {
      calls.push({ method: init.method!, url, body: init.body ? JSON.parse(init.body as string) : undefined, auth: init.headers.Authorization });
      return new Response(JSON.stringify({ success: true, data: { content: [], totalPages: 1 } }), { status: 200 });
    }),
  );
  setSession({ accessToken: "t", user: { role: "ADMIN" } as UserResponse });
});
afterEach(() => {
  clearSession();
  vi.unstubAllGlobals();
});

const last = () => calls.at(-1)!;

describe("request shapes", () => {
  it.each<[string, () => Promise<unknown>, string, string, unknown?]>([
    ["my loans by status", () => loansApi.mine("CHECKED_OUT", { page: 0, sort: "dueDate,asc" }), "GET", "/api/book-loans/me?status=CHECKED_OUT&page=0&sort=dueDate%2Casc"],
    ["my loans, all", () => loansApi.mine(undefined), "GET", "/api/book-loans/me"],
    ["borrow", () => loansApi.checkOut({ bookId: 4, type: "CHECKOUT", requestedDurationDays: 14 }), "POST", "/api/book-loans", { bookId: 4, type: "CHECKOUT", requestedDurationDays: 14 }],
    ["renew", () => loansApi.renew(9), "PATCH", "/api/book-loans/9/renew"],
    ["desk checkout", () => loansApi.checkOutFor(2, { bookId: 4, type: "CHECKOUT", requestedDurationDays: 5 }), "POST", "/api/admin/book-loans/users/2", { bookId: 4, type: "CHECKOUT", requestedDurationDays: 5 }],
    ["check in", () => loansApi.checkIn(9, { condition: "DAMAGED", damageFine: 50 }), "PATCH", "/api/admin/book-loans/9/return", { condition: "DAMAGED", damageFine: 50 }],
    ["lost", () => loansApi.markLost(9, { replacementCharge: 300 }), "PATCH", "/api/admin/book-loans/9/lost", { replacementCharge: 300 }],
    ["overdue", () => loansApi.overdue({ size: 1 }), "GET", "/api/admin/book-loans/overdue?size=1"],
    ["pay all fines", () => finesApi.pay({ paymentGateway: "STRIPE", payAllPending: true }), "POST", "/api/fines/pay", { paymentGateway: "STRIPE", payAllPending: true }],
    ["pay part of a fine", () => finesApi.pay({ paymentGateway: "STRIPE", fineIds: [3], amount: 20 }), "POST", "/api/fines/pay", { paymentGateway: "STRIPE", fineIds: [3], amount: 20 }],
    ["pay a whole fine leaves the amount to the server", () => finesApi.pay({ paymentGateway: "STRIPE", fineIds: [3], amount: undefined }), "POST", "/api/fines/pay", { paymentGateway: "STRIPE", fineIds: [3] }],
    ["take payment at the desk", () => finesApi.takePayment(3, 20.5), "PATCH", "/api/admin/fines/3/pay", { amount: 20.5 }],
    ["waive", () => finesApi.waive(3, "In hospital"), "PATCH", "/api/admin/fines/3/waive", { reason: "In hospital" }],
    ["refund", () => finesApi.refund(3, 20, "Charged twice"), "POST", "/api/admin/fines/3/refund", { amount: 20, reason: "Charged twice" }],
    ["fine history, member", () => finesApi.myHistory(3), "GET", "/api/fines/3/history"],
    ["fine history, desk", () => finesApi.history(3), "GET", "/api/admin/fines/3/history"],
    ["policy", () => finesApi.policy(), "GET", "/api/fines/policy"],
    ["found", () => loansApi.markFound(9, { condition: "GOOD", refundReplacement: true }), "PATCH", "/api/admin/book-loans/9/found", { condition: "GOOD", refundReplacement: true }],
    ["payments by type", () => paymentsApi.all("FINE", { page: 0 }), "GET", "/api/admin/payments?paymentType=FINE&page=0"],
    ["all payments", () => paymentsApi.all(undefined, { page: 0 }), "GET", "/api/admin/payments?page=0"],
    ["failed refunds", () => paymentsApi.refunds("FAILED"), "GET", "/api/admin/payments/refunds?status=FAILED"],
    ["retry a refund", () => paymentsApi.retryRefund(4), "PATCH", "/api/admin/payments/refunds/4/retry"],
    ["refunded another way", () => paymentsApi.completeRefund(4), "PATCH", "/api/admin/payments/refunds/4/complete"],
    ["fines of a loan", () => finesApi.forLoan(3), "GET", "/api/admin/fines/loans/3"],
    ["subscribe", () => subscriptionsApi.subscribe(2), "POST", "/api/subscriptions", { planId: 2 }],
    ["cancel sends the reason as a query parameter", () => subscriptionsApi.cancel(7, "Moving away"), "POST", "/api/subscriptions/7/cancel?reason=Moving+away"],
    ["pay for a membership", () => paymentsApi.forSubscription(7, "RAZORPAY"), "POST", "/api/payments/create/7", { paymentType: "MEMBERSHIP", paymentGateway: "RAZORPAY" }],
    ["disable a member", () => usersApi.disable(5), "PATCH", "/api/admin/users/5/disable"],
    ["catalogue writes go to the admin API", () => booksApi.hardDelete(1), "DELETE", "/api/admin/books/1/hard"],
    ["genre writes go to the admin API", () => genresApi.deactivate(1), "DELETE", "/api/admin/genres/1"],
  ])("%s", async (_name, run, method, url, body) => {
    await run();
    expect(last()).toMatchObject({ method, url });
    expect(last().body).toEqual(body);
    expect(last().auth).toBe("Bearer t");
  });

  it("reads plans without a token: the endpoint is public", async () => {
    await plansApi.available();
    expect(last().url).toBe("/api/subscription-plans?page=0&size=100&sort=displayOrder%2Casc");
    expect(last().auth).toBeUndefined();
  });
});

describe("allPages", () => {
  it("follows every page, 100 rows at a time, because the backend caps page size", async () => {
    const load = vi.fn(async (page: number, size: number) => ({ content: [page * size], totalPages: 3 }) as never);
    expect(await allPages(load)).toEqual([0, 100, 200]);
    expect(load.mock.calls).toEqual([[0, 100], [1, 100], [2, 100]]);
  });
});
