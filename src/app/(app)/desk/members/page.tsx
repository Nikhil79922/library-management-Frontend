import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTransition } from "@/components/motion/page-transition";
import { StaffOnly } from "@/components/shell/staff-only";
import { Members } from "./members";

export const metadata: Metadata = { title: "Members" };

/** Rendered in the browser once the in-memory session resolves, like every page in the (app) area. */
export const instant = false;

export default function MembersPage() {
  return (
    <PageTransition>
      <StaffOnly>
        <Suspense>
          <Members />
        </Suspense>
      </StaffOnly>
    </PageTransition>
  );
}
