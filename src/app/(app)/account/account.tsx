"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { authApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import { useOnHide } from "@/app/(auth)/use-on-hide";
import { useSession, useSignOut } from "@/lib/auth/use-session";
import { cn, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Badge, PageHeader } from "@/components/ui/misc";
import { Facts } from "@/components/member/list-card";

const ROLE_LABEL = { USER: "Member", ADMIN: "Administrator", LIBRARIAN: "Librarian" } as const;

export function Account() {
  const { user: signedIn } = useSession();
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

  return (
    <>
      <PageHeader title={user.fullName} description={`${ROLE_LABEL[user.role] ?? user.role}${user.createdAt ? ` since ${formatDate(user.createdAt)}` : ""}`} />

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
    </>
  );
}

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

function Contact({ value, verified }: { value: string | null; verified: boolean | null }) {
  if (!value) return <span className="font-normal text-muted">Not given</span>;
  return (
    <span className="flex flex-col items-end gap-x-3 gap-y-1 sm:flex-row sm:items-center">
      {value}
      {verified !== null && <Badge tone={verified ? "ok" : "warn"}>{verified ? "Verified" : "Not verified"}</Badge>}
    </span>
  );
}
