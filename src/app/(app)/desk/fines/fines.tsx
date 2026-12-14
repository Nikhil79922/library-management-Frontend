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

type Sort = (typeof SORTS)[number]["value"];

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
  const setSort = (v: string) => list.set({ sort: v === SORTS[0].value ? null : v, page: null });

  return (
    <>
      <PageHeader
        title="Fines"
        description="A member with an unpaid fine can’t borrow or renew. Take payment at the desk, all at once or in parts, or waive it."
      />
      <FineList
        withMember
        query={query}
        scope={tab}
        sort={{ value: sort, onChange: setSort }}
        toolbar={
          // Tabs and order share one row from sm up; on a phone the order drops below the tabs.
          <div className="-mx-4 -my-3 flex flex-col sm:-mx-5 sm:min-h-13 sm:flex-row sm:items-end sm:justify-between sm:gap-4 sm:pr-5">
            <FilterTabs
              id="desk-fines"
              label="Fine status"
              value={tab}
              options={FINE_TABS}
              onChange={(v) => list.set({ status: v === "all" ? null : v, page: null })}
              className="mx-0 px-1 sm:mx-0 sm:min-w-0 sm:flex-1 sm:border-b-0 sm:px-2"
            />
            <div className="px-4 py-3 sm:self-center sm:p-0">
              <SortSelect<Sort> label="Sort fines" value={sort} options={SORTS} onChange={setSort} />
            </div>
          </div>
        }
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
