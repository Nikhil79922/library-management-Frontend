import type { Metadata } from "next";
import { Suspense } from "react";
import { VerifyFlow } from "./verify-flow";

export const metadata: Metadata = { title: "Finish verification" };

export default function VerifyPage() {
  return (
    <Suspense>
      <VerifyFlow />
    </Suspense>
  );
}
