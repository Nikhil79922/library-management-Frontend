import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTransition } from "@/components/motion/page-transition";
import { StaffOnly } from "@/components/shell/staff-only";
import { Payments } from "./payments";

export const metadata: Metadata = { title: "Payments" };

/** Rendered in the browser once the in-memory session resolves, like every page in the (app) area. */
export const instant = false;

export default function PaymentsPage() {
  return (
    <PageTransition>
      <StaffOnly>
        <Suspense>
          <Payments />
        </Suspense>
      </StaffOnly>
    </PageTransition>
  );
}
