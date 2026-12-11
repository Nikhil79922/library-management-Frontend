import type { Metadata } from "next";
import { Suspense } from "react";
import { StaffOnly } from "@/components/shell/staff-only";
import { DeskPlans } from "./plans";

export const metadata: Metadata = { title: "Plans" };

/** Rendered in the browser once the in-memory session resolves, like every page in the (app) area. */
export const instant = false;

export default function DeskPlansPage() {
  return (
    <StaffOnly>
      <Suspense>
        <DeskPlans />
      </Suspense>
    </StaffOnly>
  );
}
