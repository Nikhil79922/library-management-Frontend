"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { keepPreviousData, useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { BookCopy, ChevronLeft, CreditCard, Receipt } from "lucide-react";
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
import { Badge, EmptyState, PageHeader, Panel, PanelHeader, StatCard } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/spinner";
import { ApiError, errorMessage } from "@/lib/api/client";
import { finesApi, loansApi, subscriptionsApi, usersApi } from "@/lib/api/endpoints";
import type { FineSummary, Subscription, UserResponse } from "@/lib/api/types";
import { useSession } from "@/lib/auth/use-session";
import { queryKeys } from "@/lib/query-config";
import { formatDate, formatMoney, plural } from "@/lib/utils";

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
        <Skeleton className="h-4 w-20" />
        <Skeleton className="mt-5 h-8 w-64" />
        <Skeleton className="mt-3 h-4 w-48" />
        <div className="mt-8 grid gap-4 border-t border-rule pt-8 sm:grid-cols-3">
          <Skeleton className="h-28 rounded-lg" />
          <Skeleton className="h-28 rounded-lg" />
          <Skeleton className="h-28 rounded-lg" />
        </div>
        <Skeleton className="mt-6 h-40 rounded-lg" />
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
      <PageHeader
        title={member.fullName}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className="wrap-anywhere">{member.email}</span>
            <Badge tone={enabled ? "ok" : "danger"}>{enabled ? "Enabled" : "Disabled"}</Badge>
          </span>
        }
        actions={
          <>
            {enabled && <Button onClick={() => setCheckingOut(true)}>Check out a book</Button>}
            {!isSelf && <AccountSwitch id={id} name={member.fullName} enabled={enabled} />}
          </>
        }
      >
        <Link
          href="/desk/members"
          className="mb-3 inline-flex items-center gap-1 text-sm text-muted transition-colors hover:text-ink pointer-coarse:-mt-3 pointer-coarse:py-3"
        >
          <ChevronLeft className="size-4" aria-hidden="true" /> Members
        </Link>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-3">
        <MembershipCard membership={membership} />
        <LimitCard membership={membership} />
        <FinesCard fines={fines} />
      </div>

      <Panel className="mt-6">
        <PanelHeader id="account-heading" title="Account" />
        <AccountFacts id={id} member={member} />
      </Panel>

      <MemberLoans id={id} />
      <MemberFines id={id} />

      <CheckoutDialog open={checkingOut} onOpenChange={setCheckingOut} userId={id} name={member.fullName} warning={warning} />
    </>
  );
}

/** A figure that couldn't be fetched: why, and a way to ask again. */
function RetryHint({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <span className="text-danger">{errorMessage(error)}</span>
      <Button size="xs" variant="secondary" onClick={onRetry}>
        Try again
      </Button>
    </span>
  );
}

function MembershipCard({ membership }: { membership: UseQueryResult<Membership> }) {
  const card = { label: "Membership", icon: CreditCard };
  if (membership.isPending) return <StatCard {...card} value={undefined} />;
  if (membership.isError) return <StatCard {...card} value={null} hint={<RetryHint error={membership.error} onRetry={() => void membership.refetch()} />} />;
  const m = membership.data;
  if (m.kind === "disabled") {
    return <StatCard {...card} value={<span className="text-muted">Not shown</span>} hint="Membership details are hidden while an account is disabled." />;
  }
  if (m.kind === "none") {
    return <StatCard {...card} value={<span className="text-muted">None</span>} hint="They need to choose a plan before they can borrow." />;
  }
  const s = m.subscription;
  return (
    <StatCard
      {...card}
      value={<span className="block truncate">{s.planName}</span>}
      hint={
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <SubscriptionState subscription={s} />
          {s.endTime && (
            <span className="tnum">
              Until {formatDate(s.endTime)}
              {s.valid && s.daysRemaining != null && s.daysRemaining > 0 && `, ${plural(s.daysRemaining, "day")} left`}
            </span>
          )}
        </span>
      }
    />
  );
}

function LimitCard({ membership }: { membership: UseQueryResult<Membership> }) {
  const card = { label: "Books at a time", icon: BookCopy };
  if (membership.isPending) return <StatCard {...card} value={undefined} />;
  const m = membership.data;
  if (m?.kind !== "active") {
    return <StatCard {...card} value={null} hint={m?.kind === "none" ? "No active membership." : m?.kind === "disabled" ? "Hidden while the account is disabled." : undefined} />;
  }
  const s = m.subscription;
  return <StatCard {...card} value={s.maxBooksAllowed} hint={`Up to ${plural(s.maxDaysPerBook, "day")} per book`} />;
}

function FinesCard({ fines }: { fines: UseQueryResult<FineSummary> }) {
  const card = { label: "Unpaid fines", icon: Receipt };
  if (fines.isPending) return <StatCard {...card} value={undefined} />;
  if (fines.isError) return <StatCard {...card} value={null} hint={<RetryHint error={fines.error} onRetry={() => void fines.refetch()} />} />;
  const summary = fines.data;
  if (summary.pendingCount === 0) {
    return <StatCard {...card} value={<span className="text-muted">None</span>} hint="No fines are holding them back from borrowing." />;
  }
  return (
    <StatCard
      {...card}
      tone="warn"
      value={formatMoney(summary.totalPending)}
      hint={`${plural(summary.pendingCount, "fine")} to settle${summary.borrowingBlocked ? " before they can borrow or renew" : ""}.`}
    />
  );
}

function Verified({ yes }: { yes: boolean | null }) {
  return <Badge tone={yes ? "ok" : "warn"}>{yes ? "Verified" : "Not verified"}</Badge>;
}

function AccountFacts({ id, member }: { id: number; member: UserResponse }) {
  const phone = member.phone ? [member.countryCode, member.phone].filter(Boolean).join(" ") : null;
  const facts: Array<[string, React.ReactNode]> = [
    ["Username", member.username],
    ["Member ID", id],
    [
      "Email",
      <span key="email" className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="wrap-anywhere">{member.email}</span>
        <Verified yes={member.emailVerified} />
      </span>,
    ],
    [
      "Phone",
      phone ? (
        <span key="phone" className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>{phone}</span>
          <Verified yes={member.phoneVerified} />
        </span>
      ) : (
        <span key="phone" className="text-muted">None</span>
      ),
    ],
    ["Country", member.country || <span key="country" className="text-muted">—</span>],
    ["Joined", formatDate(member.createdAt)],
  ];
  return (
    <dl className="grid gap-x-8 px-4 py-2 text-sm sm:grid-cols-2 sm:px-5 xl:grid-cols-3">
      {facts.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-3 border-b border-rule py-2.5 last:border-b-0 sm:[&:nth-last-child(-n+2)]:border-b-0 xl:[&:nth-last-child(-n+3)]:border-b-0">
          <dt className="text-[0.8125rem] text-muted">{label}</dt>
          <dd className="flex min-h-6 min-w-0 items-center text-ink tnum wrap-anywhere">{value}</dd>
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
        <Button variant="secondary" className="text-danger hover:bg-danger-soft" onClick={() => setConfirming(true)}>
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

/**
 * Positioned and clipped sideways, so the screen-reader-only headings at the far end of a wide table
 * stay inside its card instead of widening the page.
 */
const listFrame = "relative overflow-x-clip";

/** A record section's own heading, sitting over its tabs and table. */
function SectionHeading({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="text-base font-semibold text-ink">
      {children}
    </h2>
  );
}

function MemberLoans({ id }: { id: number }) {
  const list = useListParams();
  const tab = list.oneOf("loans", LOAN_TABS.map((t) => t.value));
  const page = list.page("loansPage");
  const q = { page, size: PAGE_SIZE, sort: tab === "OVERDUE" ? "dueDate,asc" : "checkoutDate,desc" };
  const query = useQuery({
    queryKey: [...queryKeys.loans, "user", id, { tab, ...q }],
    queryFn: () => loansApi.forUser(id, tab === "all" ? undefined : tab, q),
    placeholderData: keepPreviousData,
  });
  const goTo = (p: number) => list.goTo(p, { key: "loansPage" });
  useClampPage(query.data, query.isPlaceholderData, page, goTo);

  return (
    <section id="member-loans" aria-labelledby="loans-heading" className="mt-10 scroll-mt-20">
      <SectionHeading id="loans-heading">Loans</SectionHeading>
      <FilterTabs
        id="member-loans"
        label="Loan status"
        value={tab}
        options={LOAN_TABS}
        onChange={(v) => list.set({ loans: v === "all" ? null : v, loansPage: null })}
        className="mb-4 mt-2"
      />
      <div className={listFrame}>
        <LoanList
          query={query}
          scope={tab}
          empty={
            tab === "all"
              ? { title: "Nothing borrowed yet", description: "Books they check out show up here." }
              : { title: "No loans here", description: "They have none with this status." }
          }
          onPageChange={goTo}
        />
      </div>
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
  const goTo = (p: number) => list.goTo(p, { key: "finesPage" });
  useClampPage(query.data, query.isPlaceholderData, page, goTo);

  return (
    <section id="member-fines" aria-labelledby="fines-heading" className="mt-10 scroll-mt-20">
      <SectionHeading id="fines-heading">Fines</SectionHeading>
      <FilterTabs
        id="member-fines"
        label="Fine status"
        value={tab}
        options={FINE_TABS}
        onChange={(v) => list.set({ fines: v === "all" ? null : v, finesPage: null })}
        className="mb-4 mt-2"
      />
      <div className={listFrame}>
        <FineList
          query={query}
          scope={tab}
          empty={
            tab === "all"
              ? { title: "No fines", description: "They’ve never been fined." }
              : { title: "No fines here", description: "They have none with this status." }
          }
          onPageChange={goTo}
        />
      </div>
    </section>
  );
}
