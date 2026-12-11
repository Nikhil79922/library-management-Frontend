import { finesApi, subscriptionsApi } from "@/lib/api/endpoints";
import { ApiError } from "@/lib/api/client";
import type { Subscription } from "@/lib/api/types";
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
  | { settled: true; kind: "fine"; amount: number }
  | { settled: true; kind: "membership"; subscription: Subscription };

/**
 * Has the gateway told the library about this payment yet? Members can't read payments, so this looks
 * at what the payment was for. Fines carry the id of the payment meant to settle them.
 */
export async function checkSettled(paymentId: number, expected: PendingKind | undefined): Promise<Settlement> {
  if (expected !== "membership") {
    const fines = await finesApi.mine(undefined, { page: 0, size: 100, sort: "createdAt,desc" });
    const linked = fines.content.filter((f) => f.paymentId === paymentId);
    if (linked.length > 0) {
      return linked.every((f) => f.status !== "PENDING")
        ? { settled: true, kind: "fine", amount: linked.reduce((sum, f) => sum + f.amount, 0) }
        : { settled: false };
    }
    if (expected === "fine") return { settled: false };
  }
  const subscription = await currentSubscription();
  return subscription?.valid ? { settled: true, kind: "membership", subscription } : { settled: false };
}
