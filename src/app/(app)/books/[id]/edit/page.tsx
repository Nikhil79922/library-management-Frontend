import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTransition } from "@/components/motion/page-transition";
import { StaffOnly } from "@/components/shell/staff-only";
import { BookDetailSkeleton } from "../book-detail";
import { EditBook } from "./edit-book";

export const metadata: Metadata = { title: "Edit book" };

/**
 * The (app) area renders in the browser once the in-memory session resolves (AppShell shows a
 * spinner until then), so the server never renders this segment and instant-navigation
 * validation can only report it as dropped. Client navigations between pages are still
 * immediate: the page itself is static and ships in the prefetched App Shell.
 */
export const instant = false;

export default function EditBookPage() {
  return (
    <PageTransition>
      <StaffOnly>
        <Suspense fallback={<BookDetailSkeleton />}>
          <EditBook />
        </Suspense>
      </StaffOnly>
    </PageTransition>
  );
}
