import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTransition } from "@/components/motion/page-transition";
import { StaffOnly } from "@/components/shell/staff-only";
import { DeskFines } from "./fines";

export const metadata: Metadata = { title: "Fine desk" };

/** Rendered in the browser once the in-memory session resolves, like every page in the (app) area. */
export const instant = false;

export default function DeskFinesPage() {
  return (
    <PageTransition>
      <StaffOnly>
        <Suspense>
          <DeskFines />
        </Suspense>
      </StaffOnly>
    </PageTransition>
  );
}
