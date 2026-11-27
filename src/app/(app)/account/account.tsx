"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { CircleCheck, CircleDashed, KeyRound, LogOut, MonitorSmartphone } from "lucide-react";
import { authApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import { useSession, useSignOut } from "@/lib/auth/use-session";
import { formatDate, initials } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Badge, PageHeader, Panel } from "@/components/ui/misc";

const ROLE_LABEL = { USER: "Member", ADMIN: "Administrator", LIBRARIAN: "Librarian" } as const;

export function Account() {
  const { user } = useSession();
  const { signOut, signOutEverywhere } = useSignOut();
  const [confirmAll, setConfirmAll] = useState(false);
  const [busyAll, setBusyAll] = useState(false);

  const reset = useMutation({
    mutationFn: () => authApi.forgotPassword(user!.email),
    onSuccess: () => toast.success("Check your email", { description: `We sent a password reset link to ${user!.email}.` }),
    onError: (err) => toast.error(errorMessage(err)),
  });

  if (!user) return null;

  const phone = user.phone ? `${user.countryCode ?? ""} ${user.phone}`.trim() : null;

  return (
    <>
      <PageHeader title="Account" />

      {/* Two columns only from xl: beside the app sidebar at lg the profile panel was ~280px and hid the email. */}
      <div className="grid gap-6 sm:gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Panel className="@container overflow-hidden">
          <div className="flex items-center gap-4 border-b border-rule p-5 sm:gap-5 sm:p-6">
            <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-ink font-display text-xl text-paper sm:size-16 sm:text-2xl">
              {initials(user.fullName) || "?"}
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-2xl leading-tight text-ink line-clamp-2 wrap-break-word">{user.fullName}</h2>
              <p className="truncate text-muted">@{user.username}</p>
              <Badge tone={user.role === "USER" ? "neutral" : "green"} className="mt-2">
                {ROLE_LABEL[user.role] ?? user.role}
              </Badge>
            </div>
          </div>
          <dl className="divide-y divide-rule">
            <Row label="Email" value={user.email} verified={user.emailVerified} />
            <Row label="Phone" value={phone} verified={user.phoneVerified} />
            <Row label="Country" value={user.country} />
            <Row label="Member since" value={user.createdAt ? formatDate(user.createdAt) : null} />
          </dl>
          <p className="border-t border-rule bg-sunk/40 px-5 py-3 text-xs text-muted sm:px-6">
            Profile details can&rsquo;t be edited here yet. Ask a library administrator to change them.
          </p>
        </Panel>

        <div className="grid gap-5 md:grid-cols-2 md:items-start xl:block xl:space-y-5">
          <Panel className="p-5">
            <h2 className="flex items-center gap-2 font-display text-lg text-ink">
              <KeyRound className="size-4.5 text-green" aria-hidden="true" /> Password
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              We&rsquo;ll email you a link to set a new password. Changing it signs you out on every device.
            </p>
            <Button variant="secondary" className="mt-4 w-full" loading={reset.isPending} onClick={() => reset.mutate()}>
              Email me a reset link
            </Button>
          </Panel>

          <Panel className="p-5">
            <h2 className="flex items-center gap-2 font-display text-lg text-ink">
              <MonitorSmartphone className="size-4.5 text-green" aria-hidden="true" /> Sessions
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              Signed in somewhere you don&rsquo;t recognise? Sign out everywhere to end every session, including this one.
            </p>
            <div className="mt-4 flex flex-col gap-2">
              <Button variant="secondary" onClick={() => void signOut()}>
                <LogOut className="size-4" /> Sign out
              </Button>
              <Button variant="quiet-danger" onClick={() => setConfirmAll(true)}>
                Sign out of all devices
              </Button>
            </div>
          </Panel>
        </div>
      </div>

      <ConfirmDialog
        open={confirmAll}
        onOpenChange={setConfirmAll}
        title="Sign out of all devices?"
        description="Every active session ends, including this one. You'll need to sign in again everywhere."
        confirmLabel="Sign out everywhere"
        loading={busyAll}
        onConfirm={async () => {
          setBusyAll(true);
          await signOutEverywhere();
          setBusyAll(false);
          setConfirmAll(false);
        }}
      />
    </>
  );
}

function Row({ label, value, verified }: { label: string; value: string | null | undefined; verified?: boolean | null }) {
  return (
    // Label beside the value only when the panel itself is wide enough (container query, not viewport).
    <div className="grid gap-1 px-5 py-4 sm:px-6 @lg:grid-cols-[10rem_minmax(0,1fr)] @lg:items-center">
      <dt className="text-sm text-muted">{label}</dt>
      {/* Values wrap rather than truncate: a clipped email address is worse than a second line. */}
      <dd className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-ink">
        <span className="min-w-0 wrap-anywhere">{value || <span className="text-muted">Not provided</span>}</span>
        {value && verified === true && (
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs text-green">
            <CircleCheck className="size-3.5" aria-hidden="true" /> Verified
          </span>
        )}
        {value && verified === false && (
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs text-brass">
            <CircleDashed className="size-3.5" aria-hidden="true" /> Not verified
          </span>
        )}
      </dd>
    </div>
  );
}
