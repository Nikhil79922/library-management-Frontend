"use client";

import Link from "next/link";
import { queryOptions, useQueries, type UseQueryResult } from "@tanstack/react-query";
import { usersApi } from "@/lib/api/endpoints";
import { queryKeys } from "@/lib/query-config";
import type { UserResponse } from "@/lib/api/types";
import { cn } from "@/lib/utils";

export function memberQueryOptions(id: number) {
  return queryOptions({
    queryKey: [...queryKeys.users, "profile", id] as const,
    queryFn: () => usersApi.profile(id),
    // Names rarely change, and every row on a page asks for one.
    staleTime: 5 * 60_000,
  });
}

const byId = (results: UseQueryResult<UserResponse>[]) =>
  new Map(results.flatMap((r) => (r.data?.id != null ? [[r.data.id, r.data] as const] : [])));

/** Loans, fines, subscriptions and payments carry only a userId; this resolves the people behind a page of them. */
export function useMembersById(ids: number[]): Map<number, UserResponse> {
  return useQueries({ queries: [...new Set(ids)].map(memberQueryOptions), combine: byId });
}

/** A member's name leading to their record. Plain text that turns to a link colour on hover, as in a table. */
export function MemberLink({
  id,
  member,
  className,
  truncate,
}: {
  id: number;
  member: UserResponse | undefined;
  className?: string;
  /** Cut a long name short with an ellipsis instead of wrapping it. */
  truncate?: boolean;
}) {
  const name = member?.fullName ?? `Member ${id}`;
  return (
    <Link
      href={`/desk/members/${id}`}
      title={truncate ? name : undefined}
      className={cn(
        "inline-flex min-w-0 max-w-full items-center text-ink-soft underline-offset-2 transition-colors hover:text-accent hover:underline pointer-coarse:min-h-11",
        className,
      )}
    >
      <span className={cn("min-w-0", truncate ? "truncate" : "wrap-break-word")}>{name}</span>
    </Link>
  );
}
