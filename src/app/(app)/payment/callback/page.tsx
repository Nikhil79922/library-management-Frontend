import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTransition } from "@/components/motion/page-transition";
import { PaymentCallback } from "./payment-callback";

export const metadata: Metadata = { title: "Payment" };

/** Rendered in the browser once the session resolves; see books/[id]/page.tsx. */
export const instant = false;

export default function PaymentCallbackPage() {
  return (
    <PageTransition>
      <Suspense fallback={null}>
        <PaymentCallback />
      </Suspense>
    </PageTransition>
  );
}
