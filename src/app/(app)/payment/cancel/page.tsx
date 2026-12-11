import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTransition } from "@/components/motion/page-transition";
import { PaymentCancelled } from "./payment-cancelled";

export const metadata: Metadata = { title: "Payment not completed" };

/** Rendered in the browser once the session resolves; see books/[id]/page.tsx. */
export const instant = false;

export default function PaymentCancelPage() {
  return (
    <PageTransition>
      <Suspense fallback={null}>
        <PaymentCancelled />
      </Suspense>
    </PageTransition>
  );
}
