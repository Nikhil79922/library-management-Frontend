"use client";

import { useState } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { loansApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import type { BookLoan, BookResponse, LoanStatus } from "@/lib/api/types";
import { queryKeys, useBooksById, useFinePolicy, useMyOpenLoans } from "@/lib/hooks";
import { cn, plural } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/misc";
import { FilterTabs, Listing } from "@/components/library/listing";
import { LoanBadge, isOpenLoan } from "@/components/library/status";
import { LoanCover, OpenLoan, OpenLoanSkeleton, dayDate, dueTone, shortDate } from "@/components/member/loans";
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
      <div className="grid gap-5 lg:grid-cols-2" role="status" aria-label="Loading your loans">
        <OpenLoanSkeleton />
        <OpenLoanSkeleton />
      </div>
    );
  }

  if (open.isError) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-rule bg-surface px-4 py-4 shadow-card sm:px-5">
        <p className="text-sm text-muted">Your current loans couldn’t load. {errorMessage(open.error)}</p>
        <Button variant="secondary" size="sm" onClick={() => void open.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  if (loans.length === 0) return <NothingOnLoan />;

  const late = loans.filter((l) => l.overdue).length;
  return (
    <Section
      id="open-loans-heading"
      title="On loan now"
      aside={
        late > 0 ? (
          <p className="text-sm font-medium text-danger">{late === 1 ? "1 book is late" : `${plural(late, "book")} are late`}</p>
        ) : loans.length > 1 ? (
          <p className="text-sm text-muted">{plural(loans.length, "book")}</p>
        ) : undefined
      }
    >
      <div className={cn("grid gap-5", loans.length > 1 && "lg:grid-cols-2")}>
        {loans.map((loan, i) => (
          <OpenLoan key={loan.id} loan={loan} book={books.get(loan.bookId)} large={loans.length === 1} index={i} />
        ))}
      </div>
    </Section>
  );
}

/** Where a book would be: an empty place on the bay, a blank slip, and the way to the catalogue. */
function NothingOnLoan() {
  return (
    <section aria-labelledby="open-loans-heading" className="@container rounded-2xl bg-sunk/70 ring-1 ring-rule ring-inset">
      <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-4 p-4 @md:grid-cols-[7rem_minmax(0,1fr)] @md:gap-6 @md:p-6 @3xl:p-8">
        <div aria-hidden="true" className="grid aspect-2/3 w-full place-items-center rounded-[2px_4px_4px_2px] border border-dashed border-rule-strong bg-surface/40">
          <span className="h-px w-1/2 bg-rule-strong" />
        </div>
        <div className="relative animate-rise overflow-hidden rounded-lg bg-surface shadow-pop [animation-duration:700ms]">
          <span aria-hidden="true" className="absolute inset-x-5 top-2.5 h-[3px] border-y border-brass/80" />
          <div className="flex flex-col gap-4 px-5 pb-5 pt-7 @2xl:flex-row @2xl:items-center @2xl:justify-between @2xl:gap-8">
            <div className="min-w-0">
              <h2 id="open-loans-heading" className="font-heading text-xl font-semibold tracking-[-0.01em] text-ink @md:text-[1.375rem]">
                No books on loan
              </h2>
              <p className="mt-1 max-w-[48ch] text-sm leading-6 text-muted">Find one in the catalogue and borrow it from its page. It will show here with the date it’s due back.</p>
            </div>
            <ButtonLink href="/books" className="shrink-0 max-@md:w-full">
              Browse the catalogue
            </ButtonLink>
          </div>
        </div>
      </div>
    </section>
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
    <Section id="history-heading" title="Every loan" className="mt-12 sm:mt-14">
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
          header={
            <div className={cn(COLUMNS, cardRow)}>
              <span className="col-span-2">Book</span>
              <span>Borrowed</span>
              <span>Returned</span>
              <span className="justify-self-end">Status</span>
            </div>
          }
          row={(loan) => <LoanRow loan={loan} book={books.get(loan.bookId)} />}
        />
      </ListCard>
    </Section>
  );
}

const COLUMNS =
  "grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-4 md:grid-cols-[2.5rem_minmax(0,1fr)_6.5rem_7.5rem_8.5rem] md:gap-x-5 lg:grid-cols-[2.5rem_minmax(0,1fr)_8rem_9rem_9rem] lg:gap-x-6";

/** When it came back, or for one still out, when it's due. `lower` for the middle of a sentence. */
function Back({ loan, lower }: { loan: BookLoan; lower?: boolean }) {
  if (isOpenLoan(loan)) return <span className={cn("font-medium", dueTone(loan))}>{lower ? "due" : "Due"} {shortDate(loan.dueDate)}</span>;
  if (loan.actualReturnDate) return <span className="text-ink-soft">{lower ? "returned " : ""}{dayDate(loan.actualReturnDate)}</span>;
  return <span className="text-muted">{lower ? "not returned" : "Not returned"}</span>;
}

/** Open loans are renewed from the top of the page, so history only records. */
function LoanRow({ loan, book }: { loan: BookLoan; book: BookResponse | undefined }) {
  const renewed = loan.renewalCount > 0 ? `Renewed ${loan.renewalCount === 1 ? "once" : plural(loan.renewalCount, "time")}` : null;
  return (
    <div className={cn(COLUMNS, "py-3 transition-colors hover:bg-sunk/40", cardRow)}>
      <Link href={`/books/${loan.bookId}`} tabIndex={-1} aria-hidden="true" className="group row-span-2 block self-start md:row-span-1 md:self-center">
        <LoanCover book={book} className="shadow-sm" />
      </Link>

      <div className="min-w-0">
        <Link href={`/books/${loan.bookId}`} className="tap inline-block font-heading text-[0.9375rem] font-semibold leading-snug text-ink transition-colors wrap-break-word hover:text-accent">
          {book?.title ?? `Book ${loan.bookId}`}
        </Link>
        {book && <p className="truncate text-[0.8125rem] text-muted">{book.author}</p>}
      </div>

      <div className="justify-self-end md:order-last">
        <LoanBadge loan={loan} />
      </div>

      {/* Phones: the dates as one line under the title. */}
      <p className="col-span-2 col-start-2 text-[0.8125rem] text-muted tnum md:hidden">
        Borrowed {dayDate(loan.checkoutDate)}, <Back loan={loan} lower />
        {renewed && <span className="block">{renewed}</span>}
      </p>

      <div className="hidden text-sm text-ink-soft tnum md:block">
        {dayDate(loan.checkoutDate)}
        {renewed && <span className="block text-[0.8125rem] text-muted">{renewed}</span>}
      </div>
      <div className="hidden text-sm tnum md:block">
        <Back loan={loan} />
      </div>
    </div>
  );
}
