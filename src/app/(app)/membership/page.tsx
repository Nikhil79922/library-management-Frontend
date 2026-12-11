import type { Metadata } from "next";
import { Suspense } from "react";
import { Membership } from "./membership";

export const metadata: Metadata = { title: "Membership" };

/** Rendered in the browser once the session resolves; see books/[id]/page.tsx. */
export const instant = false;

export default function MembershipPage() {
  return (
    <Suspense fallback={null}>
      <Membership />
    </Suspense>
  );
}
