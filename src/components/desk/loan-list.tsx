"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown } from "lucide-react";
import { Listing } from "@/components/library/listing";
import { FINE_TYPE, FineBadge, LoanBadge, isOpenLoan } from "@/components/library/status";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/api/client";
import { finesApi } from "@/lib/api/endpoints";
import type { BookLoan, BookResponse, PageResponse, UserResponse } from "@/lib/api/types";
import { useBooksById } from "@/lib/hooks";
import { queryKeys } from "@/lib/query-config";
import { cn, dueLabel, formatDate, formatMoney } from "@/lib/utils";
import { FineActions, FineAmountNote, useFineSettlement, type AskFine } from "./fine-list";
import { useLoanActions } from "./loan-dialogs";
import { MemberLink, useMembersById } from "./members";

/* The check-out date waits for xl when there's a member column: five columns are too many at 768px. */
const columns = (withMember: boolean) =>
  cn(
    "md:grid md:items-start md:gap-x-5",
    withMember
      ? "md:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_7.5rem_8rem_2.25rem] xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_7rem_8rem_8.5rem_15.5rem_2.25rem]"
      : "md:grid-cols-[minmax(0,1.7fr)_7rem_7.5rem_8rem_2.25rem] xl:grid-cols-[minmax(0,1.7fr)_7rem_8rem_8.5rem_15.5rem_2.25rem]",
  );

export function LoanList({
  query,
  scope,
  withMember,
  empty,
  onPageChange,
}: {
  query: UseQueryResult<PageResponse<BookLoan>>;
  /** See Listing. */
  scope?: string;
  /** Show who has the book. Off on a member's own page. */
  withMember?: boolean;
  empty: { title: string; description?: React.ReactNode; action?: React.ReactNode };
  onPageChange: (page: number) => void;
}) {
  const loans = query.data?.content ?? [];
  const books = useBooksById(loans.map((l) => l.bookId));
  const members = useMembersById(withMember ? loans.map((l) => l.userId) : []);
  const actions = useLoanActions();
  const settlement = useFineSettlement();
  const grid = columns(!!withMember);

  return (
    <>
      <Listing
        query={query}
        scope={scope}
        noun={["loan", "loans"]}
        empty={empty}
        onPageChange={onPageChange}
        header={
          <div className={grid}>
            <span>Book</span>
            {withMember && <span>Member</span>}
            <span className={cn(withMember && "md:hidden xl:block")}>Checked out</span>
            <span>Due</span>
            <span>Status</span>
          </div>
        }
        row={(loan) => (
          <LoanRow
            loan={loan}
            book={books.get(loan.bookId)}
            member={members.get(loan.userId)}
            withMember={!!withMember}
            grid={grid}
            onCheckIn={() => actions.ask({ kind: "checkIn", loan, book: books.get(loan.bookId) })}
            onLost={() => actions.ask({ kind: "lost", loan, book: books.get(loan.bookId) })}
            onFound={() => actions.ask({ kind: "found", loan, book: books.get(loan.bookId) })}
            askFine={settlement.ask}
          />
        )}
      />
      {actions.dialog}
      {settlement.dialog}
    </>
  );
}

function LoanRow({
  loan,
  book,
  member,
  withMember,
  grid,
  onCheckIn,
  onLost,
  onFound,
  askFine,
}: {
  loan: BookLoan;
  book: BookResponse | undefined;
  member: UserResponse | undefined;
  withMember: boolean;
  grid: string;
  onCheckIn: () => void;
  onLost: () => void;
  onFound: () => void;
  askFine: AskFine;
}) {
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  const isOut = isOpenLoan(loan);
  const title = book?.title ?? `Book ${loan.bookId}`;

  return (
    <div className="py-4.5">
      <div className={cn("relative", grid)}>
        <div className="min-w-0 pr-32 md:pr-0">
          <Link href={`/books/${loan.bookId}`} className="tap group inline-block max-w-full font-display text-xl leading-snug text-ink wrap-break-word">
            <span className="draw-link">{title}</span>
          </Link>
          {book && <p className="truncate text-sm text-muted">{book.author}</p>}
        </div>
        {withMember && <MemberLink id={loan.userId} member={member} className="mt-1 md:mt-0.5" />}
        <p className={cn("mt-2 text-sm leading-6 text-ink-soft tnum md:mt-0.5", withMember && "md:hidden xl:block")}>
          <span className="text-muted md:hidden">Checked out </span>
          {formatDate(loan.checkoutDate)}
        </p>
        <div className="text-sm leading-6 tnum md:mt-0.5">
          <p className="text-ink-soft">
            <span className="text-muted md:hidden">Due </span>
            {formatDate(loan.dueDate)}
          </p>
          {isOut && <p className={cn("leading-5", loan.overdue ? "text-danger" : "text-muted")}>{dueLabel(loan.dueDate)}</p>}
          {isOut && loan.estimatedFine > 0 && <p className="leading-5 text-muted">{formatMoney(loan.estimatedFine)} fine</p>}
          {loan.actualReturnDate && <p className="leading-5 text-muted">Back {formatDate(loan.actualReturnDate)}</p>}
        </div>
        <div className="absolute right-0 top-0.5 md:static md:mt-0.5">
          <LoanBadge loan={loan} />
        </div>
        {(isOut || loan.status === "LOST") && (
          <div className="mt-4 flex flex-wrap items-center gap-2 md:order-last md:col-span-full xl:order-none xl:col-span-1 xl:mt-0 xl:justify-end">
            {isOut ? (
              <>
                <Button size="sm" variant="secondary" aria-label={`Check in ${title}`} onClick={onCheckIn}>
                  Check in
                </Button>
                <Button size="sm" variant="quiet-danger" aria-label={`Report lost: ${title}`} onClick={onLost}>
                  Report lost
                </Button>
              </>
            ) : (
              <Button size="sm" variant="secondary" aria-label={`Mark found: ${title}`} onClick={onFound}>
                Mark found
              </Button>
            )}
          </div>
        )}
        {/* Bottom right on phones, level with the buttons; its own last column from md up. */}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? detailsId : undefined}
          aria-label={`Details of ${title}`}
          onClick={() => setOpen((o) => !o)}
          className="caps absolute bottom-0 right-0 inline-flex h-9 items-center justify-center gap-1.5 max-[430px]:min-w-9 max-[430px]:pointer-coarse:min-w-11 text-muted transition-colors hover:text-ink pointer-coarse:h-11 md:static md:col-start-[-2] md:size-9 md:pointer-coarse:size-11"
        >
          <span className="max-[430px]:sr-only md:sr-only">Details</span>
          <ChevronDown className={cn("size-4 transition-transform duration-300", open && "rotate-180")} aria-hidden="true" />
        </button>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={detailsId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <LoanDetails loan={loan} askFine={askFine} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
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
    <div className="mt-5 grid gap-x-12 gap-y-6 border-l border-accent/60 py-1 pl-5 md:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[13rem_minmax(0,1fr)_minmax(0,1.3fr)]">
      <dl className="grid h-fit grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted">{label}</dt>
            <dd className="text-ink-soft tnum">{value}</dd>
          </div>
        ))}
      </dl>
      <section className="min-w-0 text-sm">
        <h3 className="text-muted">Notes</h3>
        <p className="mt-1.5 max-w-[60ch] leading-relaxed whitespace-pre-line text-ink-soft wrap-break-word">{loan.notes || "None"}</p>
      </section>
      <section className="min-w-0 text-sm md:col-span-full xl:col-span-1">
        <h3 className="text-muted">Fines</h3>
        {fines.isPending ? (
          <div className="skeleton mt-2 h-5 w-40" role="status" aria-label="Loading fines" />
        ) : fines.isError ? (
          <p className="mt-1.5 text-danger">{errorMessage(fines.error)}</p>
        ) : fines.data.length === 0 ? (
          <p className="mt-1.5 text-ink-soft">None</p>
        ) : (
          <ul className="divide-y divide-rule">
            {fines.data.map((fine) => (
              <li key={fine.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 py-2.5">
                <span className="min-w-20 text-ink-soft">{FINE_TYPE[fine.type]}</span>
                <span className="min-w-14 text-ink tnum">
                  {formatMoney(fine.amount)}
                  <FineAmountNote fine={fine} />
                </span>
                <FineBadge status={fine.status} />
                <span className="sm:ml-auto">
                  <FineActions fine={fine} ask={askFine} />
                </span>
                {fine.reason && <span className="w-full text-muted wrap-break-word">{fine.reason}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
