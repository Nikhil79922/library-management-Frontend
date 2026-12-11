import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTransition } from "@/components/motion/page-transition";
import { BookGridSkeleton } from "@/components/book/book-bits";
import { Catalogue } from "./catalogue";

export const metadata: Metadata = { title: "Catalogue" };

/**
 * The (app) area renders in the browser once the in-memory session resolves (AppShell shows a
 * spinner until then), so the server never renders this segment and instant-navigation
 * validation can only report it as dropped. Client navigations between pages are still
 * immediate: the page itself is static and ships in the prefetched App Shell.
 */
export const instant = false;

export default function BooksPage() {
  return (
    <PageTransition>
      <Suspense fallback={<BookGridSkeleton />}>
        <Catalogue />
      </Suspense>
    </PageTransition>
  );
}
