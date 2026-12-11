import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTransition } from "@/components/motion/page-transition";
import { Fines } from "./fines";

export const metadata: Metadata = { title: "Fines" };

/** Rendered in the browser once the session resolves; see books/[id]/page.tsx. */
export const instant = false;

export default function FinesPage() {
  return (
    <PageTransition>
      <Suspense fallback={null}>
        <Fines />
      </Suspense>
    </PageTransition>
  );
}
