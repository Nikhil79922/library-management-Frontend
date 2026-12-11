import type { Metadata } from "next";
import { Suspense } from "react";
import { PaymentSuccess } from "./payment-success";

export const metadata: Metadata = { title: "Payment" };

/** Rendered in the browser once the session resolves; see books/[id]/page.tsx. */
export const instant = false;

export default function PaymentSuccessPage() {
  return (
    <Suspense fallback={null}>
      <PaymentSuccess />
    </Suspense>
  );
}
