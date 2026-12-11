"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { LoanList } from "@/components/desk/loan-list";
import { useMembersById } from "@/components/desk/members";
import { DESK_PAGE_SIZE, useClampPage, useListParams } from "@/components/desk/use-list-params";
import { FilterTabs } from "@/components/library/listing";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/misc";
import { loansApi } from "@/lib/api/endpoints";
import type { LoanStatus } from "@/lib/api/types";
import { useBooksById } from "@/lib/hooks";
import { queryKeys } from "@/lib/query-config";

const TABS = [
  { value: "all", label: "All" },
  { value: "CHECKED_OUT", label: "On loan" },
  { value: "OVERDUE", label: "Overdue" },
  { value: "RETURNED", label: "Returned" },
  { value: "LOST", label: "Lost" },
  { value: "DAMAGED", label: "Damaged" },
] as const;

const SORTS = [
  { value: "checkoutDate,desc", label: "Latest checkout" },
  { value: "checkoutDate,asc", label: "Earliest checkout" },
  { value: "dueDate,asc", label: "Due first" },
  { value: "dueDate,desc", label: "Due last" },
] as const;

export function DeskLoans() {
  const list = useListParams();
  const status = list.oneOf("status", TABS.map((t) => t.value));
  const userId = list.id("member");
  const bookId = list.id("book");
  const page = list.page();
  // The longest overdue come first; everything else starts with the newest.
  const defaultSort = status === "OVERDUE" ? "dueDate,asc" : "checkoutDate,desc";
  const sort = list.oneOf("sort", [defaultSort, ...SORTS.map((s) => s.value)]);
  const q = { page, size: DESK_PAGE_SIZE, sort };
  const filtered = userId !== undefined || bookId !== undefined;

  const query = useQuery({
    queryKey: [...queryKeys.loans, "desk", { status, userId, bookId, ...q }],
    queryFn: () => {
      if (status === "OVERDUE") return filtered ? loansApi.search({ overdue: true, userId, bookId }, q) : loansApi.overdue(q);
      return loansApi.search({ status: status === "all" ? undefined : (status satisfies LoanStatus), userId, bookId }, q);
    },
    placeholderData: keepPreviousData,
  });
  useClampPage(query.data, query.isPlaceholderData, page, (p) => list.goTo(p));

  const member = useMembersById(userId ? [userId] : []).get(userId ?? 0);
  const book = useBooksById(bookId ? [bookId] : []).get(bookId ?? 0);
  const scope = [userId && `by ${member?.fullName ?? `member ${userId}`}`, bookId && `of ${book?.title ?? `book ${bookId}`}`].filter(Boolean).join(" ");

  return (
    <>
      <PageHeader title="Loans" description="Check books in as they come back, and report the ones that won’t. Late fines are added for you." />
      <div className="flex flex-col gap-5 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <IdFilter
          key={`${userId ?? ""}-${bookId ?? ""}`}
          userId={userId}
          bookId={bookId}
          onApply={(member, book) => list.set({ member, book, page: null })}
        />
        <Field label="Sort by" className="sm:w-48">
          <Select value={sort} onChange={(e) => list.set({ sort: e.target.value === defaultSort ? null : e.target.value, page: null })}>
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <FilterTabs
        id="desk-loans"
        label="Loan status"
        value={status}
        options={TABS}
        onChange={(v) => list.set({ status: v === "all" ? null : v, sort: null, page: null })}
      />
      {scope && (
        <p className="pt-5 text-ink-soft" aria-live="polite">
          Showing loans {scope}
        </p>
      )}
      <LoanList
        withMember
        query={query}
        scope={`${status}|${userId ?? ""}|${bookId ?? ""}`}
        empty={
          filtered
            ? { title: "No loans match", description: "Check the member and book IDs, or try another status." }
            : status === "OVERDUE"
              ? { title: "Nothing is overdue", description: "Every book that’s out is still within its loan." }
              : { title: "No loans here", description: "Loans show up here as books are checked out." }
        }
        onPageChange={(p) => list.goTo(p)}
      />
    </>
  );
}

const positiveId = (v: string) => /^[1-9]\d{0,14}$/.test(v);

/** The only two filters the loan search applies. IDs show in a loan's details and in page addresses. */
function IdFilter({
  userId,
  bookId,
  onApply,
}: {
  userId: number | undefined;
  bookId: number | undefined;
  onApply: (member: string | null, book: string | null) => void;
}) {
  const [member, setMember] = useState(userId ? String(userId) : "");
  const [book, setBook] = useState(bookId ? String(bookId) : "");
  const [tried, setTried] = useState(false);
  const problem = (v: string) => (tried && v && !positiveId(v) ? "Use a number" : undefined);

  return (
    <form
      noValidate
      className="grid grid-cols-[1fr_1fr_auto] items-end gap-3 sm:flex sm:items-start"
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        const [m, b] = [member.trim(), book.trim()];
        if ((!m || positiveId(m)) && (!b || positiveId(b))) onApply(m || null, b || null);
      }}
    >
      <Field label="Member ID" error={problem(member.trim())} className="sm:w-28">
        <Input inputMode="numeric" className="tnum" value={member} onChange={(e) => setMember(e.target.value)} />
      </Field>
      <Field label="Book ID" error={problem(book.trim())} className="sm:w-28">
        <Input inputMode="numeric" className="tnum" value={book} onChange={(e) => setBook(e.target.value)} />
      </Field>
      <Button type="submit" variant="secondary" className="h-11 sm:mt-6.5">
        Filter
      </Button>
      {(userId || bookId) && (
        <Button variant="ghost" className="h-11 justify-self-start max-sm:col-span-full sm:mt-6.5" onClick={() => onApply(null, null)}>
          Clear
        </Button>
      )}
    </form>
  );
}
