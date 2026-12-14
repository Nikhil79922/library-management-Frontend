import { finesApi, subscriptionsApi } from "@/lib/api/endpoints";
import { ApiError } from "@/lib/api/client";
import type { PaymentVerifyRequest, Subscription } from "@/lib/api/types";
import type { PendingKind } from "@/lib/pending-payment";

/** The active subscription, or null where the API answers 404. Always asks the server. */
async function currentSubscription(): Promise<Subscription | null> {
  try {
    return await subscriptionsApi.mine();
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

export type Settlement =
  | { settled: false }
  | { settled: true; kind: "fine"; /** What went towards the fines: 0 when they'd been settled some other way first. */ amount: number; /** Some of it is still to pay. */ part: boolean }
  | { settled: true; kind: "membership"; subscription: Subscription };

/**
 * Has the gateway told the library about this payment yet? Members can't read payments, so this looks
 * at what the payment was for. Fines carry the id and status of their latest payment; one that pays only
 * part of a fine leaves it to pay, but is confirmed all the same.
 */
export async function checkSettled(paymentId: number, expected: PendingKind | undefined): Promise<Settlement> {
  if (expected !== "membership") {
    const fines = await finesApi.mine(undefined, { page: 0, size: 100, sort: "createdAt,desc" });
    const linked = fines.content.filter((f) => f.paymentId === paymentId);
    if (linked.length > 0) {
      if (!linked.every((f) => f.status !== "PENDING" || f.paymentStatus === "CONFIRMED")) return { settled: false };
      const histories = await Promise.all(linked.map((f) => finesApi.myHistory(f.id)));
      const parts = histories.flatMap((h) => h.payments.filter((p) => p.paymentId === paymentId));
      // Fines paid before payments were kept one by one have no parts, only a total of their own.
      const amount = parts.length > 0 ? parts.reduce((sum, p) => sum + p.appliedAmount, 0) : linked.reduce((sum, f) => sum + f.paidAmount, 0);
      return { settled: true, kind: "fine", amount, part: linked.some((f) => f.status === "PENDING") };
    }
    if (expected === "fine") return { settled: false };
  }
  const subscription = await currentSubscription();
  return subscription?.valid ? { settled: true, kind: "membership", subscription } : { settled: false };
}

/**
 * What POST /payments/verify needs, from the address Stripe sends the member back to: the Checkout Session ID,
 * and the transaction ID (from the address, or the payment this browser started). Null when either is missing.
 */
export function stripeVerifyRequest(params: URLSearchParams, savedTransactionId?: string | null): PaymentVerifyRequest | null {
  const gatewayReferenceId = params.get("session_id")?.trim();
  const transactionId = params.get("transaction_id")?.trim() || savedTransactionId?.trim();
  // Stripe swaps {CHECKOUT_SESSION_ID} for the real one; an address that still has the placeholder isn't from Stripe.
  if (!gatewayReferenceId || gatewayReferenceId.includes("{") || !transactionId) return null;
  return { transactionId, gatewayReferenceId };
}
