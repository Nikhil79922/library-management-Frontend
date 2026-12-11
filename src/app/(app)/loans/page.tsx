import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTransition } from "@/components/motion/page-transition";
import { Loans } from "./loans";

export const metadata: Metadata = { title: "Loans" };

/** Rendered in the browser once the session resolves; see books/[id]/page.tsx. */
export const instant = false;

export default function LoansPage() {
  return (
    <PageTransition>
      <Suspense fallback={null}>
        <Loans />
      </Suspense>
    </PageTransition>
  );
}
