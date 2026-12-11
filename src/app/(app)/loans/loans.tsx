"use client";

import { useState } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { loansApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import type { BookLoan, BookResponse, LoanStatus, PageResponse } from "@/lib/api/types";
import { queryKeys, useBooksById, useMyOpenLoans } from "@/lib/hooks";
import { cn, dueLabel, formatDate, plural } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/misc";
import { FilterTabs, Listing } from "@/components/library/listing";
import { LoanBadge, isOpenLoan, loanStatus } from "@/components/library/status";
import { LoanCover, OpenLoan, dueTone } from "@/components/member/loans";
import { Section } from "@/components/member/section";

type Tab = "ALL" | LoanStatus;

const TABS: ReadonlyArray<{ value: Tab; label: string }> = [
  { value: "ALL", label: "All" },
  { value: "CHECKED_OUT", label: "On loan" },
  { value: "OVERDUE", label: "Overdue" },
  { value: "RETURNED", label: "Returned" },
  { value: "LOST", label: "Lost" },
  { value: "DAMAGED", label: "Damaged" },
];

const EMPTY: Record<Tab, { title: string; description?: string }> = {
  ALL: { title: "No loans yet", description: "Every book you borrow is listed here, now and after you return it." },
  CHECKED_OUT: { title: "Nothing on loan" },
  OVERDUE: { title: "Nothing overdue", description: "Every book you have is still within its loan." },
  RETURNED: { title: "Nothing returned yet" },
  LOST: { title: "No lost books" },
  DAMAGED: { title: "No damaged books" },
};

const PAGE_SIZE = 10;
const SORT = "checkoutDate,desc";

/**
 * One page of the member's loans. Nothing in the backend moves a late loan's status to OVERDUE, so asking for
 * that status comes back empty; the overdue tab reads the loans still out and keeps the ones flagged late.
 */
async function loadLoans(tab: Tab, page: number): Promise<PageResponse<BookLoan>> {
  if (tab !== "OVERDUE") return loansApi.mine(tab === "ALL" ? undefined : tab, { page, size: PAGE_SIZE, sort: SORT });
  const [out, late] = await Promise.all(
    (["CHECKED_OUT", "OVERDUE"] as const).map((status) => loansApi.mine(status, { page: 0, size: 100, sort: SORT })),
  );
  const content = [...late.content, ...out.content].filter((l) => loanStatus(l) === "OVERDUE");
  return {
    content,
    page: 0,
    size: Math.max(content.length, 1),
    totalElements: content.length,
    totalPages: 1,
    first: true,
    last: true,
    empty: content.length === 0,
  };
}

export function Loans() {
  return (
    <>
      <PageHeader
        title="Loans"
        description="Renewing adds 7 days to a loan, as long as the book isn’t late and you have no fines to pay."
      />
      <OpenLoans />
      <History />
    </>
  );
}

function OpenLoans() {
  const open = useMyOpenLoans();
  const loans = open.data ?? [];
  const books = useBooksById(loans.map((l) => l.bookId));

  if (open.isPending) {
    return (
      <div className="grid gap-x-16 gap-y-10 xl:grid-cols-2" role="status" aria-label="Loading your loans">
        {[0, 1].map((i) => (
          <div key={i} className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-9">
            <div className="skeleton aspect-[2/3]" />
            <div>
              <div className="skeleton h-4 w-24" />
              <div className="skeleton mt-4 h-14 w-3/4" />
              <div className="skeleton mt-5 h-6 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (open.isError) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-rule pb-8">
        <p className="text-muted">Your current loans couldn’t load. {errorMessage(open.error)}</p>
        <Button variant="secondary" onClick={() => void open.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  if (loans.length === 0) {
    return (
      <div className="flex flex-wrap items-end justify-between gap-6 py-4 sm:py-8">
        <p className="max-w-[16ch] font-display text-4xl leading-[1.05] text-ink sm:text-6xl">You have nothing on loan.</p>
        <ButtonLink href="/books" size="lg">
          Browse the catalogue
        </ButtonLink>
      </div>
    );
  }

  return (
    <section aria-label="On loan now" className={cn("grid gap-x-16 gap-y-12 sm:gap-y-16", loans.length > 1 && "xl:grid-cols-2")}>
      {loans.map((loan, i) => (
        <OpenLoan key={loan.id} loan={loan} book={books.get(loan.bookId)} large={loans.length === 1} index={i} />
      ))}
    </section>
  );
}

function History() {
  const [tab, setTab] = useState<Tab>("ALL");
  const [page, setPage] = useState(0);
  const loans = useQuery({
    queryKey: [...queryKeys.loans, "me", "history", tab, page],
    queryFn: () => loadLoans(tab, page),
    placeholderData: keepPreviousData,
  });
  const books = useBooksById(loans.data?.content.map((l) => l.bookId) ?? []);

  if (tab === "ALL" && loans.data?.totalElements === 0) return null;

  return (
    <Section id="history-heading" title="Every loan" className="mt-20 sm:mt-32">
      <FilterTabs
        id="loans"
        label="Show loans"
        value={tab}
        options={TABS}
        onChange={(t) => {
          setTab(t);
          setPage(0);
        }}
      />
      <Listing
        query={loans}
        scope={tab}
        noun={["loan", "loans"]}
        onPageChange={setPage}
        empty={EMPTY[tab]}
        row={(loan) => <LoanRow loan={loan} book={books.get(loan.bookId)} />}
      />
    </Section>
  );
}

function outcome(loan: BookLoan) {
  if (isOpenLoan(loan)) return dueLabel(loan.dueDate);
  if (loan.actualReturnDate) return `Returned ${formatDate(loan.actualReturnDate)}`;
  return `Was due ${formatDate(loan.dueDate)}`;
}

/** Open loans are renewed from the top of the page, so history only records. */
function LoanRow({ loan, book }: { loan: BookLoan; book: BookResponse | undefined }) {
  const open = isOpenLoan(loan);
  return (
    <div className="grid grid-cols-[3rem_minmax(0,1fr)] gap-x-5 gap-y-3 py-5 md:grid-cols-[3.5rem_minmax(0,1fr)_13rem_9rem] md:items-center md:gap-x-8">
      <div className="row-span-3 md:row-span-1">
        <LoanCover book={book} />
      </div>
      <div className="min-w-0">
        <Link href={`/books/${loan.bookId}`} className="tap inline-block font-display text-[1.375rem] leading-tight text-ink transition-colors wrap-break-word hover:text-accent sm:text-2xl">
          {book?.title ?? `Book ${loan.bookId}`}
        </Link>
        <p className="mt-1 text-sm text-muted">
          Borrowed {formatDate(loan.checkoutDate)}
          {loan.renewalCount > 0 && `, renewed ${loan.renewalCount === 1 ? "once" : plural(loan.renewalCount, "time")}`}
        </p>
      </div>
      <div className="text-sm">
        <p className={open ? dueTone(loan) : "text-muted"}>{outcome(loan)}</p>
        {open && <p className="mt-0.5 text-muted tnum">{formatDate(loan.dueDate)}</p>}
      </div>
      <div className="md:justify-self-end">
        <LoanBadge loan={loan} />
      </div>
    </div>
  );
}
