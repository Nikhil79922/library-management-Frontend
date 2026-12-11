import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTransition } from "@/components/motion/page-transition";
import { StaffOnly } from "@/components/shell/staff-only";
import { MemberDetail } from "./member-detail";

export const metadata: Metadata = { title: "Member" };

/** Rendered in the browser once the in-memory session resolves, like every page in the (app) area. */
export const instant = false;

export default function MemberDetailPage() {
  return (
    <PageTransition>
      <StaffOnly>
        <Suspense>
          <MemberDetail />
        </Suspense>
      </StaffOnly>
    </PageTransition>
  );
}
