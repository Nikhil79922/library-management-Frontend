import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTransition } from "@/components/motion/page-transition";
import { StaffOnly } from "@/components/shell/staff-only";
import { DeskLoans } from "./loans";

export const metadata: Metadata = { title: "Loan desk" };

/** Rendered in the browser once the in-memory session resolves, like every page in the (app) area. */
export const instant = false;

export default function DeskLoansPage() {
  return (
    <PageTransition>
      <StaffOnly>
        <Suspense>
          <DeskLoans />
        </Suspense>
      </StaffOnly>
    </PageTransition>
  );
}
