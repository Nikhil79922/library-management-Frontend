"use client";

import Link from "next/link";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { FINE_TYPE, FineBadge, LoanBadge, isOpenLoan } from "@/components/library/status";
import { Button } from "@/components/ui/button";
import { DataTable, IdCell, TwoLine, type Column, type TableSort } from "@/components/ui/data-table";
import { errorMessage } from "@/lib/api/client";
import { finesApi } from "@/lib/api/endpoints";
import type { BookLoan, BookResponse, PageResponse } from "@/lib/api/types";
import { useBooksById } from "@/lib/hooks";
import { queryKeys } from "@/lib/query-config";
import { cn, dueLabel, formatDate, formatMoney } from "@/lib/utils";
import { FineActions, FineAmountNote, useFineSettlement, type AskFine } from "./fine-list";
import { useLoanActions } from "./loan-dialogs";
import { MemberLink, useMembersById } from "./members";

const bookTitle = (loan: BookLoan, book: BookResponse | undefined) => book?.title ?? `Book ${loan.bookId}`;

export function LoanList({
  query,
  scope = "",
  withMember,
  empty,
  onPageChange,
  toolbar,
  sort,
  className,
}: {
  query: UseQueryResult<PageResponse<BookLoan>>;
  /** What the list is showing (a tab, a filter). A new scope closes any open details. */
  scope?: string;
  /** Show who has the book. Off on a member's own page. */
  withMember?: boolean;
  empty: { title: string; description?: React.ReactNode; action?: React.ReactNode };
  onPageChange: (page: number) => void;
  /** Filters, tabs and sort, at the top of the table's card. */
  toolbar?: React.ReactNode;
  /** Makes the date headings sort the list. Leave out where the order is fixed. */
  sort?: TableSort;
  className?: string;
}) {
  const loans = query.data?.content ?? [];
  const books = useBooksById(loans.map((l) => l.bookId));
  const members = useMembersById(withMember ? loans.map((l) => l.userId) : []);
  const actions = useLoanActions();
  const settlement = useFineSettlement();
  const titleOf = (loan: BookLoan) => bookTitle(loan, books.get(loan.bookId));

  const columns: Column<BookLoan>[] = [
    { key: "id", header: "ID", cell: (loan) => <IdCell id={loan.id} />, className: "w-16" },
    {
      key: "book",
      header: "Book",
      cell: (loan) => {
        const book = books.get(loan.bookId);
        return (
          <TwoLine
            className="max-w-88"
            primary={
              <Link href={`/books/${loan.bookId}`} className="hover:text-accent hover:underline">
                {bookTitle(loan, book)}
              </Link>
            }
            secondary={book?.author}
          />
        );
      },
    },
    ...(withMember
      ? [
          {
            key: "member",
            header: "Member",
            cell: (loan: BookLoan) => (
              <div className="min-w-24 max-w-44">
                <MemberLink id={loan.userId} member={members.get(loan.userId)} className="block truncate pointer-coarse:leading-11" />
              </div>
            ),
          } satisfies Column<BookLoan>,
        ]
      : []),
    {
      key: "checkout",
      header: "Checked out",
      sort: "checkoutDate",
      firstDir: "desc",
      cell: (loan) => formatDate(loan.checkoutDate),
      className: "whitespace-nowrap tnum",
    },
    { key: "due", header: "Due", sort: "dueDate", firstDir: "asc", cell: (loan) => <DueCell loan={loan} />, className: "whitespace-nowrap" },
    {
      key: "fine",
      header: "Late fine",
      align: "right",
      cell: (loan) =>
        isOpenLoan(loan) && loan.estimatedFine > 0 ? (
          <span className="font-medium text-danger">{formatMoney(loan.estimatedFine)}</span>
        ) : (
          <span className="text-muted">—</span>
        ),
      className: "whitespace-nowrap",
    },
    { key: "status", header: "Status", cell: (loan) => <LoanBadge loan={loan} /> },
  ];

  return (
    <>
      <DataTable
        query={query}
        toolbar={toolbar}
        // The open details stick to the visible part of the card when the table scrolls sideways.
        className={cn("@container", className)}
        columns={columns}
        sort={sort}
        minWidth={withMember ? "min-w-[880px]" : "min-w-[760px]"}
        noun={["loan", "loans"]}
        empty={empty}
        onPageChange={onPageChange}
        rowKey={(loan) => `${scope}:${loan.id}`}
        rowLabel={titleOf}
        actions={(loan) => {
          const book = books.get(loan.bookId);
          const title = titleOf(loan);
          if (isOpenLoan(loan)) {
            return (
              <>
                <Button size="xs" variant="secondary" aria-label={`Check in ${title}`} onClick={() => actions.ask({ kind: "checkIn", loan, book })}>
                  Check in
                </Button>
                <Button size="xs" variant="quiet-danger" aria-label={`Report lost: ${title}`} onClick={() => actions.ask({ kind: "lost", loan, book })}>
                  Report lost
                </Button>
              </>
            );
          }
          if (loan.status === "LOST") {
            return (
              <Button size="xs" variant="secondary" aria-label={`Mark found: ${title}`} onClick={() => actions.ask({ kind: "found", loan, book })}>
                Mark found
              </Button>
            );
          }
          return null;
        }}
        expand={(loan) => <LoanDetails loan={loan} askFine={settlement.ask} />}
      />
      {actions.dialog}
      {settlement.dialog}
    </>
  );
}

/** The due date, and under it how long is left, how late it is, or when it came back. */
function DueCell({ loan }: { loan: BookLoan }) {
  const note = isOpenLoan(loan) ? dueLabel(loan.dueDate) : loan.actualReturnDate ? `Back ${formatDate(loan.actualReturnDate)}` : null;
  return (
    <div className="tnum">
      <div className="text-ink-soft">{formatDate(loan.dueDate)}</div>
      {note && <div className={cn("text-[0.8125rem]", isOpenLoan(loan) && loan.overdue ? "text-danger" : "text-muted")}>{note}</div>}
    </div>
  );
}

function DetailsHeading({ children }: { children: React.ReactNode }) {
  return <h3 className="mb-2 text-xs font-medium text-muted">{children}</h3>;
}

function LoanDetails({ loan, askFine }: { loan: BookLoan; askFine: AskFine }) {
  const fines = useQuery({ queryKey: [...queryKeys.fines, "loan", loan.id], queryFn: () => finesApi.forLoan(loan.id) });
  const facts: Array<[string, React.ReactNode]> = [
    ["Loan ID", loan.id],
    ["Member ID", loan.userId],
    ["Book ID", loan.bookId],
    ["Renewals", `${loan.renewalCount} of ${loan.maxRenewalCount} used`],
  ];
  return (
    <div
      className={cn(
        "sticky left-4 grid w-[calc(100cqw-2rem)] overflow-hidden rounded-lg border border-rule bg-surface text-sm sm:left-5 sm:w-[calc(100cqw-2.5rem)]",
        "md:grid-cols-[14rem_minmax(0,1fr)] xl:grid-cols-[14rem_minmax(0,1fr)_minmax(0,1.7fr)]",
      )}
    >
      <section className="px-4 py-3">
        <DetailsHeading>Loan</DetailsHeading>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1">
          {facts.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted">{label}</dt>
              <dd className="text-right text-ink tnum">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="min-w-0 border-t border-rule px-4 py-3 md:border-l md:border-t-0">
        <DetailsHeading>Notes</DetailsHeading>
        <p className={cn("max-w-[60ch] whitespace-pre-line leading-5 wrap-break-word", loan.notes ? "text-ink-soft" : "text-muted")}>{loan.notes || "None"}</p>
      </section>
      <section className="min-w-0 border-t border-rule px-4 py-3 md:col-span-full xl:col-span-1 xl:border-l xl:border-t-0">
        <DetailsHeading>Fines</DetailsHeading>
        {fines.isPending ? (
          <div className="skeleton h-5 w-40 rounded" role="status" aria-label="Loading fines" />
        ) : fines.isError ? (
          <p className="text-danger">{errorMessage(fines.error)}</p>
        ) : fines.data.length === 0 ? (
          <p className="text-muted">None</p>
        ) : (
          // Laid out by the room the section has, not the screen: it's narrow beside the notes, wide below them.
          <ul className="@container -my-2 divide-y divide-rule">
            {fines.data.map((fine) => (
              <li
                key={fine.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 py-2.5 @md:grid-cols-[minmax(0,1fr)_5.5rem_5.5rem_10.5rem] @md:gap-y-0.5"
              >
                <div className="font-medium text-ink">{FINE_TYPE[fine.type]}</div>
                <div className="text-right tnum">
                  <span className="font-medium text-ink">{formatMoney(fine.amount)}</span>
                  <FineAmountNote fine={fine} className="text-xs" />
                </div>
                <div className="order-2 @md:order-none">
                  <FineBadge status={fine.status} />
                </div>
                <div className="order-2 flex justify-end @md:order-none">
                  <FineActions fine={fine} ask={askFine} />
                </div>
                {fine.reason && <p className="order-1 col-span-full text-[0.8125rem] text-muted wrap-break-word @md:order-none">{fine.reason}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
