"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { authApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import type { UserResponse } from "@/lib/api/types";
import { useOnHide } from "@/app/(auth)/use-on-hide";
import { useSession, useSignOut } from "@/lib/auth/use-session";
import { cn, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Badge, PageHeader } from "@/components/ui/misc";
import { Facts } from "@/components/member/list-card";

const ROLE_LABEL = { USER: "Member", ADMIN: "Administrator", LIBRARIAN: "Librarian" } as const;

export function Account() {
  const { user: signedIn, canManage } = useSession();
  const { signOut, signOutEverywhere } = useSignOut();
  const [confirmAll, setConfirmAll] = useState(false);
  const [busyAll, setBusyAll] = useState(false);
  useOnHide(() => setConfirmAll(false));

  // The session's copy is from sign-in, so show it at once and replace it when the current one arrives.
  const profile = useQuery({ queryKey: ["profile", signedIn?.username], queryFn: authApi.profile, enabled: signedIn !== null });
  const user = profile.data ?? signedIn;

  const reset = useMutation({
    mutationFn: () => authApi.forgotPassword(user!.email),
    onSuccess: () => toast.success("Reset link sent", { description: `Check ${user!.email}.` }),
    onError: (err) => toast.error(errorMessage(err)),
  });

  if (!user) return null;

  const phone = user.phone ? `${user.countryCode ?? ""} ${user.phone}`.trim() : null;
  const header = <PageHeader title={user.fullName} description={`${ROLE_LABEL[user.role] ?? user.role}${user.createdAt ? ` since ${formatDate(user.createdAt)}` : ""}`} />;
  const confirm = (
    <ConfirmDialog
      open={confirmAll}
      onOpenChange={setConfirmAll}
      title="Sign out of all devices?"
      description="Every active session ends, including this one. You’ll need to sign in again everywhere."
      confirmLabel="Sign out of all devices"
      loading={busyAll}
      onConfirm={async () => {
        setBusyAll(true);
        await signOutEverywhere();
        setBusyAll(false);
        setConfirmAll(false);
      }}
    />
  );

  // The staff console's version, as it was.
  if (canManage) {
    return (
      <>
        {header}

        <div className="space-y-6 sm:space-y-8">
          <Part title="Your details" description="Ask a library administrator to change any of these." flush>
            <Facts
              rows={[
                ["Username", user.username],
                ["Email", <Contact key="e" value={user.email} verified={user.emailVerified} />],
                ["Phone", <Contact key="p" value={phone} verified={user.phoneVerified} />],
                ["Country", user.country || <span className="font-normal text-muted">Not given</span>],
              ]}
            />
          </Part>

          <Part title="Password" description="We’ll email you a link to set a new one. Changing it signs you out on every device.">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <p className="min-w-0 text-sm text-muted wrap-anywhere">
                The link goes to <span className="font-medium text-ink">{user.email}</span>
              </p>
              <Button variant="secondary" loading={reset.isPending} onClick={() => reset.mutate()}>
                Email me a reset link
              </Button>
            </div>
          </Part>

          <Part title="Signing out" description="If you don’t recognise a device that’s signed in as you, sign out of all of them.">
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => void signOut()}>
                Sign out
              </Button>
              <Button variant="quiet-danger" onClick={() => setConfirmAll(true)}>
                Sign out of all devices
              </Button>
            </div>
          </Part>
        </div>

        {confirm}
      </>
    );
  }

  return (
    <>
      {header}

      <div className="space-y-12 sm:space-y-14">
        <Chapter id="details-heading" title="Your details" description="What the library has on record for you. To change any of it, ask at the library desk.">
          <DetailRows user={user} phone={phone} />
        </Chapter>

        <Chapter id="security-heading" title="Security" description="Your password, and where you’re signed in.">
          <div className="divide-y divide-rule">
            <Row
              title="Password"
              description={
                <>
                  We’ll email a link to set a new one to <span className="font-medium text-ink wrap-anywhere">{user.email}</span>. Changing it signs you out on
                  every device.
                </>
              }
            >
              <Button variant="secondary" loading={reset.isPending} onClick={() => reset.mutate()}>
                Email me a reset link
              </Button>
            </Row>
            <Row title="This device" description="Sign out here when you’re done, especially on a shared computer.">
              <Button variant="secondary" onClick={() => void signOut()}>
                Sign out
              </Button>
            </Row>
            <Row title="All devices" description="If you don’t recognise a device that’s signed in as you, sign out of all of them.">
              <Button variant="quiet-danger" className="max-sm:-ml-4 sm:-mr-4" onClick={() => setConfirmAll(true)}>
                Sign out of all devices
              </Button>
            </Row>
          </div>
        </Chapter>
      </div>

      {confirm}
    </>
  );
}

/* ---------------- Members ---------------- */

/** A titled part of the page: the heading and what it's for on the left, a white panel on the right. */
function Chapter({ id, title, description, children }: { id: string; title: string; description: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-x-12 gap-y-4 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] xl:gap-x-16">
      <div>
        <h2 id={id} className="font-heading text-xl font-semibold tracking-[-0.01em] text-ink sm:text-[1.375rem]">
          {title}
        </h2>
        <p className="mt-1.5 max-w-[44ch] text-sm leading-6 text-muted">{description}</p>
      </div>
      <div className="min-w-0 animate-rise self-start overflow-hidden rounded-xl border border-rule bg-surface shadow-card [animation-duration:450ms]">{children}</div>
    </section>
  );
}

function DetailRows({ user, phone }: { user: UserResponse; phone: string | null }) {
  const notGiven = <span className="text-muted">Not given</span>;
  const rows: Array<[string, React.ReactNode]> = [
    ["Name", user.fullName],
    ["Username", user.username],
    ...(user.id != null ? [["Member number", String(user.id).padStart(5, "0")] as [string, React.ReactNode]] : []),
    ["Email", <Contact key="e" value={user.email} verified={user.emailVerified} start />],
    ["Phone", <Contact key="p" value={phone} verified={user.phoneVerified} start />],
    ["Country", user.country || notGiven],
  ];
  return (
    <dl className="divide-y divide-rule">
      {rows.map(([label, value]) => (
        <div key={label} className="grid gap-x-6 gap-y-0.5 px-4 py-3.5 text-sm sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-baseline sm:px-6">
          <dt className="text-muted">{label}</dt>
          <dd className="min-w-0 font-medium text-ink wrap-anywhere tnum">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One thing you can do, said plainly, with its button. */
function Row({ title, description, children }: { title: string; description: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 px-4 py-4 sm:px-6 sm:py-5">
      <div className="min-w-0 flex-1 basis-64">
        <h3 className="text-[0.9375rem] font-semibold text-ink">{title}</h3>
        <p className="mt-0.5 text-sm leading-6 text-muted">{description}</p>
      </div>
      {children}
    </div>
  );
}

/* ---------------- Staff ---------------- */

/** Heading and explanation on the left, a card with what you can do about it on the right. */
function Part({ title, description, flush, children }: { title: string; description: string; flush?: boolean; children: React.ReactNode }) {
  return (
    <section className="grid gap-x-10 gap-y-3 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] xl:gap-x-16">
      <div className="lg:pt-4">
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        <p className="mt-1 max-w-[42ch] text-sm leading-6 text-muted">{description}</p>
      </div>
      <div className={cn("animate-rise self-start rounded-lg border border-rule bg-surface shadow-card [animation-duration:450ms]", flush ? "py-1" : "px-4 py-4 sm:px-5")}>{children}</div>
    </section>
  );
}

/** `start`: in a left-aligned list (members); otherwise the value sits at the right of its row. */
function Contact({ value, verified, start }: { value: string | null; verified: boolean | null; start?: boolean }) {
  if (!value) return <span className="font-normal text-muted">Not given</span>;
  return (
    <span className={cn("flex flex-col gap-x-3 gap-y-1 sm:flex-row sm:items-center", start ? "items-start" : "items-end")}>
      {value}
      {verified !== null && <Badge tone={verified ? "ok" : "warn"}>{verified ? "Verified" : "Not verified"}</Badge>}
    </span>
  );
}
