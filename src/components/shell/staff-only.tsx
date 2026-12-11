"use client";

import { useSession } from "@/lib/auth/use-session";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";

/** Hides the desk and catalogue-management screens from members (the API enforces it too). */
export function StaffOnly({ children }: { children: React.ReactNode }) {
  const { canManage } = useSession();
  if (!canManage) {
    return (
      <EmptyState
        className="mt-10"
        title="This page is for administrators"
        description="Your account can browse and borrow, but not run the desk."
        action={<ButtonLink href="/books">Browse the catalogue</ButtonLink>}
      />
    );
  }
  return <>{children}</>;
}
