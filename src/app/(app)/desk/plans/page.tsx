import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTransition } from "@/components/motion/page-transition";
import { StaffOnly } from "@/components/shell/staff-only";
import { DeskPlans } from "./plans";

export const metadata: Metadata = { title: "Plans" };

/** Rendered in the browser once the in-memory session resolves, like every page in the (app) area. */
export const instant = false;

export default function DeskPlansPage() {
  return (
    <PageTransition>
      <StaffOnly>
        <Suspense>
          <DeskPlans />
        </Suspense>
      </StaffOnly>
    </PageTransition>
  );
}
