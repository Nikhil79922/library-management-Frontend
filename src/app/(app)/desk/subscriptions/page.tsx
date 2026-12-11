import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTransition } from "@/components/motion/page-transition";
import { StaffOnly } from "@/components/shell/staff-only";
import { Subscriptions } from "./subscriptions";

export const metadata: Metadata = { title: "Subscriptions" };

/** Rendered in the browser once the in-memory session resolves, like every page in the (app) area. */
export const instant = false;

export default function SubscriptionsPage() {
  return (
    <PageTransition>
      <StaffOnly>
        <Suspense>
          <Subscriptions />
        </Suspense>
      </StaffOnly>
    </PageTransition>
  );
}
