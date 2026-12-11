import type { Metadata } from "next";
import { Suspense } from "react";
import { PaymentCallback } from "./payment-callback";

export const metadata: Metadata = { title: "Payment" };

/** Rendered in the browser once the session resolves; see books/[id]/page.tsx. */
export const instant = false;

export default function PaymentCallbackPage() {
  return (
    <Suspense fallback={null}>
      <PaymentCallback />
    </Suspense>
  );
}
