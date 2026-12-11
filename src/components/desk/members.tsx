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

export function MemberLink({ id, member, className }: { id: number; member: UserResponse | undefined; className?: string }) {
  return (
    <Link
      href={`/desk/members/${id}`}
      className={cn("group inline-flex min-w-0 max-w-full items-center text-ink-soft hover:text-ink pointer-coarse:min-h-11", className)}
    >
      <span className="draw-link min-w-0 wrap-break-word">{member?.fullName ?? `Member ${id}`}</span>
    </Link>
  );
}
