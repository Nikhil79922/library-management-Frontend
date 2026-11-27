"use client";

import { useSession } from "@/lib/auth/use-session";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";

/** Hides catalogue-management screens from members. */
export function StaffOnly({ children }: { children: React.ReactNode }) {
  const { canManage } = useSession();
  if (!canManage) {
    return (
      <EmptyState
        className="mt-10"
        title="This page is for library staff"
        description="Only administrators and librarians can change the catalogue. You can still browse every book."
        action={<ButtonLink href="/books">Browse the catalogue</ButtonLink>}
      />
    );
  }
  return <>{children}</>;
}
