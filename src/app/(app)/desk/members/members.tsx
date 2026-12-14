"use client";

import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { SortSelect } from "@/components/desk/sort-select";
import { DESK_PAGE_SIZE, useClampPage, useListParams } from "@/components/desk/use-list-params";
import { DataTable, IdCell, Toolbar, TwoLine, type Column } from "@/components/ui/data-table";
import { Badge, PageHeader } from "@/components/ui/misc";
import { usersApi } from "@/lib/api/endpoints";
import type { Role, UserListItem } from "@/lib/api/types";
import { queryKeys } from "@/lib/query-config";
import { plural } from "@/lib/utils";

/* Each field the list sorts by, both ways, so the column headings can turn the order round. */
const SORTS = [
  { value: "id,desc", label: "Newest first" },
  { value: "id,asc", label: "Oldest first" },
  { value: "fullName,asc", label: "Name, A to Z" },
  { value: "fullName,desc", label: "Name, Z to A" },
  { value: "username,asc", label: "Username, A to Z" },
  { value: "username,desc", label: "Username, Z to A" },
  { value: "enabled,asc", label: "Disabled first" },
  { value: "enabled,desc", label: "Enabled first" },
] as const;

type Sort = (typeof SORTS)[number]["value"];

const ROLE: Record<Role, string> = { USER: "Member", LIBRARIAN: "Librarian", ADMIN: "Administrator" };

const columns: Column<UserListItem>[] = [
  { key: "id", header: "ID", sort: "id", firstDir: "desc", className: "w-20", cell: (m) => <IdCell id={m.id} /> },
  {
    key: "name",
    header: "Name",
    sort: "fullName",
    cell: (m) => (
      <TwoLine
        className="max-w-88"
        primary={
          <Link
            href={`/desk/members/${m.id}`}
            className="underline-offset-2 transition-colors hover:text-accent hover:underline pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center"
          >
            {m.fullName}
          </Link>
        }
        secondary={m.email}
      />
    ),
  },
  { key: "username", header: "Username", sort: "username", cell: (m) => <span className="text-ink-soft">{m.username}</span> },
  { key: "role", header: "Role", className: "hidden md:table-cell", cell: (m) => <span className="text-ink-soft">{ROLE[m.role] ?? m.role}</span> },
  {
    key: "account",
    header: "Account",
    sort: "enabled",
    className: "w-32",
    cell: (m) => <Badge tone={m.enabled ? "neutral" : "danger"}>{m.enabled ? "Enabled" : "Disabled"}</Badge>,
  },
];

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
  const setSort = (v: string) => list.set({ sort: v === SORTS[0].value ? null : v, page: null });
  const total = query.data?.totalElements;

  return (
    <>
      <PageHeader title="Members" description="Open a member to see what they have out, check out a book for them, or disable their account." />
      <DataTable
        query={query}
        caption="Members"
        className="relative"
        columns={columns}
        minWidth="min-w-[540px] md:min-w-[640px]"
        sort={{ value: sort, onChange: setSort }}
        noun={["member", "members"]}
        empty={{ title: "No members yet", description: "People appear here once they register." }}
        onPageChange={(p) => list.goTo(p)}
        toolbar={
          <Toolbar
            className="items-center"
            end={<SortSelect<Sort> label="Sort members" value={sort} options={SORTS} onChange={setSort} />}
          >
            <p className="text-sm text-muted tnum">{total === undefined ? " " : plural(total, "member")}</p>
          </Toolbar>
        }
      />
    </>
  );
}
