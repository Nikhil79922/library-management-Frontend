import type { Metadata } from "next";
import { PageTransition } from "@/components/motion/page-transition";
import { PageHeader } from "@/components/ui/misc";
import { StaffOnly } from "@/components/shell/staff-only";
import { BookForm } from "@/components/book/book-form";

export const metadata: Metadata = { title: "Add a book" };

/**
 * The (app) area renders in the browser once the in-memory session resolves (AppShell shows a
 * spinner until then), so the server never renders this segment and instant-navigation
 * validation can only report it as dropped. Client navigations between pages are still
 * immediate: the page itself is static and ships in the prefetched App Shell.
 */
export const instant = false;

export default function NewBookPage() {
  return (
    <PageTransition>
      <StaffOnly>
        <PageHeader title="Add a book" description="Fields are required unless marked optional." />
        <BookForm />
      </StaffOnly>
    </PageTransition>
  );
}
