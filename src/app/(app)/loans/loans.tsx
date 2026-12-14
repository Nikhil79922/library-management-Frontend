"use client";

import { useState } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { loansApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import type { BookLoan, BookResponse, LoanStatus } from "@/lib/api/types";
import { queryKeys, useBooksById, useFinePolicy, useMyOpenLoans } from "@/lib/hooks";
import { cn, dueLabel, formatDate, plural } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { FilterTabs, Listing } from "@/components/library/listing";
import { LoanBadge, isOpenLoan } from "@/components/library/status";
import { LoanCover, OpenLoan, dueTone } from "@/components/member/loans";
import { ListCard, cardRow, cardTabs } from "@/components/member/list-card";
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

export function Loans() {
  const { renewalExtensionDays } = useFinePolicy();
  return (
    <>
      <PageHeader
        title="Loans"
        description={`Renewing adds ${plural(renewalExtensionDays, "day")} to a loan, as long as the book isn’t late and you have no fines to pay.`}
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
      <div className="grid gap-4 lg:grid-cols-2" role="status" aria-label="Loading your loans">
        {[0, 1].map((i) => (
          <div key={i} className="flex gap-5 rounded-lg border border-rule bg-surface p-5 shadow-card">
            <div className="skeleton aspect-[2/3] w-24 shrink-0 rounded-sm" />
            <div className="flex-1">
              <div className="skeleton h-4 w-1/2 rounded" />
              <div className="skeleton mt-2 h-3.5 w-1/3 rounded" />
              <div className="skeleton mt-6 h-7 w-24 rounded" />
              <div className="skeleton mt-8 h-1.5 w-full rounded-full" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (open.isError) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-rule bg-surface px-4 py-4 shadow-card sm:px-5">
        <p className="text-sm text-muted">Your current loans couldn’t load. {errorMessage(open.error)}</p>
        <Button variant="secondary" size="sm" onClick={() => void open.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  if (loans.length === 0) {
    return (
      <EmptyState
        className="bg-surface"
        title="You have nothing on loan."
        description="Find a book in the catalogue and borrow it from its page."
        action={<ButtonLink href="/books">Browse the catalogue</ButtonLink>}
      />
    );
  }

  return (
    <Section id="open-loans-heading" title="On loan now">
      <div className={cn("grid gap-4", loans.length > 1 && "lg:grid-cols-2")}>
        {loans.map((loan, i) => (
          <OpenLoan key={loan.id} loan={loan} book={books.get(loan.bookId)} large={loans.length === 1} index={i} />
        ))}
      </div>
    </Section>
  );
}

function History() {
  const [tab, setTab] = useState<Tab>("ALL");
  const [page, setPage] = useState(0);
  const loans = useQuery({
    queryKey: [...queryKeys.loans, "me", "history", tab, page],
    queryFn: () => loansApi.mine(tab === "ALL" ? undefined : tab, { page, size: 10, sort: "checkoutDate,desc" }),
    placeholderData: keepPreviousData,
  });
  const books = useBooksById(loans.data?.content.map((l) => l.bookId) ?? []);

  if (tab === "ALL" && loans.data?.totalElements === 0) return null;

  return (
    <Section id="history-heading" title="Every loan" className="mt-10 sm:mt-12">
      <ListCard
        tabs={
          <FilterTabs
            id="loans"
            label="Show loans"
            value={tab}
            options={TABS}
            className={cardTabs}
            onChange={(t) => {
              setTab(t);
              setPage(0);
            }}
          />
        }
      >
        <Listing
          query={loans}
          scope={tab}
          noun={["loan", "loans"]}
          onPageChange={setPage}
          empty={EMPTY[tab]}
          row={(loan) => <LoanRow loan={loan} book={books.get(loan.bookId)} />}
        />
      </ListCard>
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
    <div
      className={cn(
        "grid grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-x-4 gap-y-1.5 py-3 transition-colors hover:bg-sunk/40 md:grid-cols-[2.25rem_minmax(0,1fr)_12rem_9rem] md:gap-x-6",
        cardRow,
      )}
    >
      <div className="row-span-3 self-start md:row-span-1 md:self-center">
        <LoanCover book={book} />
      </div>
      <div className="min-w-0">
        <Link href={`/books/${loan.bookId}`} className="tap inline-block text-sm font-medium text-ink transition-colors wrap-break-word hover:text-accent">
          {book?.title ?? `Book ${loan.bookId}`}
        </Link>
        <p className="text-[0.8125rem] text-muted">
          Borrowed {formatDate(loan.checkoutDate)}
          {loan.renewalCount > 0 && `, renewed ${loan.renewalCount === 1 ? "once" : plural(loan.renewalCount, "time")}`}
        </p>
      </div>
      <div className="text-[0.8125rem] md:text-sm">
        <p className={open ? dueTone(loan) : "text-muted"}>{outcome(loan)}</p>
        {open && <p className="text-muted tnum">{formatDate(loan.dueDate)}</p>}
      </div>
      <div className="md:justify-self-end">
        <LoanBadge loan={loan} />
      </div>
    </div>
  );
}
