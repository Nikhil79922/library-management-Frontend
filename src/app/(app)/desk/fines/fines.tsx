"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { FINE_TABS, FineList, fineTabStatus } from "@/components/desk/fine-list";
import { SortSelect } from "@/components/desk/sort-select";
import { DESK_PAGE_SIZE, useClampPage, useListParams } from "@/components/desk/use-list-params";
import { FilterTabs } from "@/components/library/listing";
import { PageHeader } from "@/components/ui/misc";
import { finesApi } from "@/lib/api/endpoints";
import { queryKeys } from "@/lib/query-config";

const SORTS = [
  { value: "createdAt,desc", label: "Newest first" },
  { value: "createdAt,asc", label: "Oldest first" },
  { value: "amount,desc", label: "Largest amount" },
  { value: "amount,asc", label: "Smallest amount" },
] as const;

export function DeskFines() {
  const list = useListParams();
  const tab = list.oneOf("status", FINE_TABS.map((t) => t.value));
  const sort = list.oneOf("sort", SORTS.map((s) => s.value));
  const page = list.page();
  const q = { page, size: DESK_PAGE_SIZE, sort };
  const query = useQuery({
    queryKey: [...queryKeys.fines, "desk", { tab, ...q }],
    queryFn: () => finesApi.all(fineTabStatus(tab), q),
    placeholderData: keepPreviousData,
  });
  useClampPage(query.data, query.isPlaceholderData, page, (p) => list.goTo(p));

  return (
    <>
      <PageHeader
        title="Fines"
        description="A member with an unpaid fine can’t borrow or renew. Take payment at the desk, all at once or in parts, or waive it."
        actions={
          <SortSelect
            label="Sort fines"
            value={sort}
            options={SORTS}
            onChange={(v) => list.set({ sort: v === SORTS[0].value ? null : v, page: null })}
          />
        }
      />
      <FilterTabs
        id="desk-fines"
        label="Fine status"
        value={tab}
        options={FINE_TABS}
        onChange={(v) => list.set({ status: v === "all" ? null : v, page: null })}
      />
      <FineList
        withMember
        query={query}
        scope={tab}
        empty={
          tab === "PENDING"
            ? { title: "Nothing to collect", description: "Every fine has been paid or waived." }
            : { title: "No fines here", description: "Fines are added when a book comes back late or damaged, or is lost." }
        }
        onPageChange={(p) => list.goTo(p)}
      />
    </>
  );
}
