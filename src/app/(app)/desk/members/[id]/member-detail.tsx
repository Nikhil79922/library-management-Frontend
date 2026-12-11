"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft } from "lucide-react";
import { toast } from "sonner";
import { useOnHide } from "@/app/(auth)/use-on-hide";
import { CheckoutDialog } from "@/components/desk/checkout-dialog";
import { FINE_TABS, FineList, fineTabStatus } from "@/components/desk/fine-list";
import { LoanList } from "@/components/desk/loan-list";
import { memberQueryOptions } from "@/components/desk/members";
import { SubscriptionState } from "@/components/desk/subscription-state";
import { useClampPage, useListParams } from "@/components/desk/use-list-params";
import { FilterTabs } from "@/components/library/listing";
import { Button, ButtonLink } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Badge, EmptyState, PageHeader } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/spinner";
import { ApiError, errorMessage } from "@/lib/api/client";
import { finesApi, loansApi, subscriptionsApi, usersApi } from "@/lib/api/endpoints";
import type { FineSummary, Subscription, UserResponse } from "@/lib/api/types";
import { useSession } from "@/lib/auth/use-session";
import { queryKeys } from "@/lib/query-config";
import { cn, formatDate, formatMoney, plural } from "@/lib/utils";

const PAGE_SIZE = 10;

export function MemberDetail() {
  const { id } = useParams<{ id: string }>();
  const memberId = /^[1-9]\d{0,14}$/.test(id) ? Number(id) : null;
  const member = useQuery({ ...memberQueryOptions(memberId ?? 0), enabled: memberId !== null });

  if (memberId === null || (member.error instanceof ApiError && member.error.status === 404)) {
    return (
      <EmptyState
        className="mt-10"
        title="No such member"
        description="The link may be wrong, or the account is gone."
        action={<ButtonLink href="/desk/members">All members</ButtonLink>}
      />
    );
  }
  if (member.isPending) {
    return (
      <div role="status" aria-label="Loading">
        <Skeleton className="mt-12 h-16 w-2/3 max-w-xl" />
        <Skeleton className="mt-6 h-5 w-56" />
        <div className="mt-16 grid gap-10 lg:grid-cols-3">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      </div>
    );
  }
  if (member.isError) {
    return (
      <EmptyState
        className="mt-10"
        title="This member couldn’t load"
        description={errorMessage(member.error)}
        action={
          <Button variant="secondary" onClick={() => void member.refetch()}>
            Try again
          </Button>
        }
      />
    );
  }
  // Keyed, so moving from one member to another never carries an open dialog across.
  return <MemberRecord key={memberId} id={memberId} member={member.data} />;
}

/** A missing subscription (404) and a disabled account (403) are answers here, not failures. */
type Membership = { kind: "active"; subscription: Subscription } | { kind: "none" } | { kind: "disabled" };

function useMembership(userId: number) {
  return useQuery({
    queryKey: [...queryKeys.subscriptions, "user", userId],
    queryFn: async (): Promise<Membership> => {
      try {
        return { kind: "active", subscription: await subscriptionsApi.forUser(userId) };
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return { kind: "none" };
        if (err instanceof ApiError && err.status === 403) return { kind: "disabled" };
        throw err;
      }
    },
  });
}

function MemberRecord({ id, member }: { id: number; member: UserResponse }) {
  const { user } = useSession();
  const [checkingOut, setCheckingOut] = useState(false);
  const enabled = member.enabled !== false;
  const membership = useMembership(id);
  const fines = useQuery({ queryKey: [...queryKeys.fines, "user", id, "summary"], queryFn: () => finesApi.userSummary(id) });
  // Disabling the account you're signed in with would lock you out of the desk.
  const isSelf = user?.id === id;

  const warning = fines.data?.borrowingBlocked
    ? `${member.fullName} has ${formatMoney(fines.data.totalPending)} in unpaid fines, which have to be settled before another book can go out.`
    : membership.data?.kind === "none"
      ? `${member.fullName} has no active membership, so the library won’t lend to them yet.`
      : null;

  return (
    <>
      <Link
        href="/desk/members"
        className="mb-6 inline-flex items-center gap-1 text-sm text-muted hover:text-ink pointer-coarse:-mt-3 pointer-coarse:mb-3 pointer-coarse:py-3"
      >
        <ChevronLeft className="size-4" aria-hidden="true" /> Members
      </Link>
      <PageHeader
        title={member.fullName}
        description={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="wrap-anywhere">{member.email}</span>
            {!enabled && <Badge tone="danger">Disabled</Badge>}
          </span>
        }
        actions={
          <>
            {enabled && <Button onClick={() => setCheckingOut(true)}>Check out a book</Button>}
            {!isSelf && <AccountSwitch id={id} name={member.fullName} enabled={enabled} />}
          </>
        }
      />

      <div className="grid divide-y divide-rule border-b border-rule *:py-7 *:first:pt-0 lg:grid-cols-3 lg:divide-x lg:divide-y-0 lg:pb-10 lg:*:px-10 lg:*:py-0 lg:*:first:pl-0 lg:*:last:pr-0">
        <section aria-labelledby="membership-heading">
          <SummaryHeading id="membership-heading">Membership</SummaryHeading>
          {membership.isPending ? (
            <SummarySkeleton />
          ) : membership.isError ? (
            <SummaryError error={membership.error} onRetry={() => void membership.refetch()} />
          ) : (
            <MembershipSummary membership={membership.data} />
          )}
        </section>
        <section aria-labelledby="fines-summary-heading">
          <SummaryHeading id="fines-summary-heading">Unpaid fines</SummaryHeading>
          {fines.isPending ? (
            <SummarySkeleton />
          ) : fines.isError ? (
            <SummaryError error={fines.error} onRetry={() => void fines.refetch()} />
          ) : (
            <FinesSummary summary={fines.data} />
          )}
        </section>
        <section aria-labelledby="account-heading">
          <SummaryHeading id="account-heading">Account</SummaryHeading>
          <AccountFacts id={id} member={member} />
        </section>
      </div>

      <MemberLoans id={id} />
      <MemberFines id={id} />

      <CheckoutDialog open={checkingOut} onOpenChange={setCheckingOut} userId={id} name={member.fullName} warning={warning} />
    </>
  );
}

function SummaryHeading({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="text-sm text-muted">
      {children}
    </h2>
  );
}

const summaryValue = "mt-2 font-display text-4xl leading-none text-ink wrap-break-word";
const summaryNote = "mt-3 max-w-[40ch] text-sm leading-relaxed text-ink-soft";

function SummarySkeleton() {
  return (
    <div role="status" aria-label="Loading">
      <Skeleton className="mt-3 h-9 w-40" />
      <Skeleton className="mt-4 h-4 w-52" />
    </div>
  );
}

function SummaryError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <>
      <p className="mt-3 text-sm text-danger">{errorMessage(error)}</p>
      <Button size="sm" variant="secondary" className="mt-3" onClick={onRetry}>
        Try again
      </Button>
    </>
  );
}

function MembershipSummary({ membership }: { membership: Membership }) {
  if (membership.kind === "disabled") {
    return (
      <>
        <p className={cn(summaryValue, "text-muted")}>Not shown</p>
        <p className={summaryNote}>Membership details are hidden while an account is disabled.</p>
      </>
    );
  }
  if (membership.kind === "none") {
    return (
      <>
        <p className={cn(summaryValue, "text-muted")}>None</p>
        <p className={summaryNote}>They need to choose a plan before they can borrow.</p>
      </>
    );
  }
  const s = membership.subscription;
  return (
    <>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className={cn(summaryValue, "mt-0")}>{s.planName}</p>
        <SubscriptionState subscription={s} />
      </div>
      <p className={cn(summaryNote, "tnum")}>
        {s.endTime && (
          <>
            Until {formatDate(s.endTime)}
            {s.valid && s.daysRemaining != null && s.daysRemaining > 0 && `, ${plural(s.daysRemaining, "day")} left`}.{" "}
          </>
        )}
        Up to {plural(s.maxBooksAllowed, "book")} at a time.
      </p>
    </>
  );
}

function FinesSummary({ summary }: { summary: FineSummary }) {
  if (summary.pendingCount === 0) {
    return (
      <>
        <p className={cn(summaryValue, "text-muted")}>None</p>
        <p className={summaryNote}>No fines are holding them back from borrowing.</p>
      </>
    );
  }
  return (
    <>
      <p className={cn(summaryValue, "text-warn tnum")}>{formatMoney(summary.totalPending)}</p>
      <p className={summaryNote}>
        {plural(summary.pendingCount, "fine")} to settle{summary.borrowingBlocked && " before they can borrow or renew"}.
      </p>
    </>
  );
}

function AccountFacts({ id, member }: { id: number; member: UserResponse }) {
  const phone = member.phone ? [member.countryCode, member.phone].filter(Boolean).join(" ") : null;
  const verified = (yes: boolean | null) => (yes ? "Verified" : "Not verified");
  const facts: Array<[string, React.ReactNode]> = [
    ["Username", member.username],
    ["Member ID", id],
    ["Email", verified(member.emailVerified)],
    ["Phone", phone ? `${phone} (${verified(member.phoneVerified).toLowerCase()})` : "None"],
    ["Country", member.country || "—"],
    ["Joined", formatDate(member.createdAt)],
  ];
  return (
    <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1.5 text-sm">
      {facts.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted">{label}</dt>
          <dd className="text-ink-soft tnum wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function AccountSwitch({ id, name, enabled }: { id: number; name: string; enabled: boolean }) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  useOnHide(() => setConfirming(false));

  const change = useMutation({
    mutationFn: () => (enabled ? usersApi.disable(id) : usersApi.enable(id)),
    onSuccess: () => toast.success(enabled ? "Account disabled" : "Account enabled", { description: name }),
    // A 409 means someone else already changed it; the refetch below shows the real state.
    onError: (err) => toast.error(errorMessage(err)),
    onSettled: async () => {
      setConfirming(false);
      void queryClient.invalidateQueries({ queryKey: queryKeys.subscriptions });
      await queryClient.invalidateQueries({ queryKey: queryKeys.users });
    },
  });

  return (
    <>
      {enabled ? (
        <Button variant="quiet-danger" onClick={() => setConfirming(true)}>
          Disable account
        </Button>
      ) : (
        <Button variant="secondary" loading={change.isPending} onClick={() => change.mutate()}>
          Enable account
        </Button>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Disable ${name}?`}
        description="They won’t be able to sign in or borrow. Books they already have stay on their record, and you can enable the account again at any time."
        confirmLabel="Disable account"
        loading={change.isPending}
        onConfirm={() => change.mutate()}
      />
    </>
  );
}

const LOAN_TABS = [
  { value: "all", label: "All" },
  { value: "CHECKED_OUT", label: "On loan" },
  { value: "OVERDUE", label: "Overdue" },
  { value: "RETURNED", label: "Returned" },
  { value: "LOST", label: "Lost" },
  { value: "DAMAGED", label: "Damaged" },
] as const;

const sectionHeading = "font-display text-4xl leading-none text-ink sm:text-5xl";

function MemberLoans({ id }: { id: number }) {
  const list = useListParams();
  const tab = list.oneOf("loans", LOAN_TABS.map((t) => t.value));
  const page = list.page("loansPage");
  const q = { page, size: PAGE_SIZE, sort: tab === "OVERDUE" ? "dueDate,asc" : "checkoutDate,desc" };
  const query = useQuery({
    queryKey: [...queryKeys.loans, "user", id, { tab, ...q }],
    queryFn: () =>
      // Stored statuses can lag behind the due date, so "overdue" is asked for by date rather than by status.
      tab === "OVERDUE" ? loansApi.search({ userId: id, overdue: true }, q) : loansApi.forUser(id, tab === "all" ? undefined : tab, q),
    placeholderData: keepPreviousData,
  });
  const goTo = (p: number) => list.goTo(p, { key: "loansPage", listId: "member-loans" });
  useClampPage(query.data, query.isPlaceholderData, page, goTo);

  return (
    <section id="member-loans" aria-labelledby="loans-heading" className="scroll-mt-24 pt-16">
      <h2 id="loans-heading" className={sectionHeading}>
        Loans
      </h2>
      <div className="mt-4">
        <FilterTabs
          id="member-loans"
          label="Loan status"
          value={tab}
          options={LOAN_TABS}
          onChange={(v) => list.set({ loans: v === "all" ? null : v, loansPage: null })}
        />
      </div>
      <LoanList
        query={query}
        empty={
          tab === "all"
            ? { title: "Nothing borrowed yet", description: "Books they check out show up here." }
            : { title: "No loans here", description: "They have none with this status." }
        }
        onPageChange={goTo}
      />
    </section>
  );
}

function MemberFines({ id }: { id: number }) {
  const list = useListParams();
  const tab = list.oneOf("fines", FINE_TABS.map((t) => t.value));
  const page = list.page("finesPage");
  const q = { page, size: PAGE_SIZE, sort: "createdAt,desc" };
  const query = useQuery({
    queryKey: [...queryKeys.fines, "user", id, { tab, ...q }],
    queryFn: () => finesApi.forUser(id, fineTabStatus(tab), q),
    placeholderData: keepPreviousData,
  });
  const goTo = (p: number) => list.goTo(p, { key: "finesPage", listId: "member-fines" });
  useClampPage(query.data, query.isPlaceholderData, page, goTo);

  return (
    <section id="member-fines" aria-labelledby="fines-heading" className="scroll-mt-24 pt-16">
      <h2 id="fines-heading" className={sectionHeading}>
        Fines
      </h2>
      <div className="mt-4">
        <FilterTabs
          id="member-fines"
          label="Fine status"
          value={tab}
          options={FINE_TABS}
          onChange={(v) => list.set({ fines: v === "all" ? null : v, finesPage: null })}
        />
      </div>
      <FineList
        query={query}
        empty={
          tab === "all"
            ? { title: "No fines", description: "They’ve never been fined." }
            : { title: "No fines here", description: "They have none with this status." }
        }
        onPageChange={goTo}
      />
    </section>
  );
}
