"use client";

import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { SortSelect } from "@/components/desk/sort-select";
import { DESK_PAGE_SIZE, useClampPage, useListParams } from "@/components/desk/use-list-params";
import { Listing } from "@/components/library/listing";
import { Badge, PageHeader } from "@/components/ui/misc";
import { usersApi } from "@/lib/api/endpoints";
import { queryKeys } from "@/lib/query-config";
import { cn } from "@/lib/utils";

const SORTS = [
  { value: "id,desc", label: "Newest first" },
  { value: "id,asc", label: "Oldest first" },
  { value: "fullName,asc", label: "Name, A to Z" },
  { value: "username,asc", label: "Username, A to Z" },
  { value: "enabled,asc", label: "Disabled first" },
] as const;

const grid = "md:grid md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.6fr)_6.5rem] md:items-baseline md:gap-x-6";

export function Members() {
  const list = useListParams();
  const page = list.page();
  const sort = list.oneOf("sort", SORTS.map((s) => s.value));
  const q = { page, size: DESK_PAGE_SIZE, sort };
  const query = useQuery({
    queryKey: [...queryKeys.users, "list", q],
    queryFn: () => usersApi.list(q),
    placeholderData: keepPreviousData,
  });
  useClampPage(query.data, query.isPlaceholderData, page, (p) => list.goTo(p));

  return (
    <>
      <PageHeader
        title="Members"
        description="Open a member to see what they have out, check out a book for them, or disable their account."
        actions={
          <SortSelect
            label="Sort members"
            value={sort}
            options={SORTS}
            onChange={(v) => list.set({ sort: v === SORTS[0].value ? null : v, page: null })}
          />
        }
      />
      <Listing
        query={query}
        noun={["member", "members"]}
        empty={{ title: "No members yet", description: "People appear here once they register." }}
        onPageChange={(p) => list.goTo(p)}
        header={
          <div className={grid}>
            <span>Name</span>
            <span>Username</span>
            <span>Email</span>
            <span>Account</span>
          </div>
        }
        row={(m) => (
          <Link href={`/desk/members/${m.id}`} className={cn("group relative block py-4.5", grid)}>
            <span className="block min-w-0 truncate pr-24 font-display text-2xl leading-tight text-ink transition-colors duration-300 group-hover:text-accent md:pr-0">
              {m.fullName}
            </span>
            <span className="mt-1 block truncate text-ink-soft md:mt-0">{m.username}</span>
            <span className="block truncate text-muted">{m.email}</span>
            <span className="absolute right-0 top-5.5 md:static">
              <Badge tone={m.enabled ? "neutral" : "danger"}>{m.enabled ? "Enabled" : "Disabled"}</Badge>
            </span>
          </Link>
        )}
      />
    </>
  );
}
