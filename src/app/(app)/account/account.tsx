"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { authApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import { useOnHide } from "@/app/(auth)/use-on-hide";
import { useSession, useSignOut } from "@/lib/auth/use-session";
import { formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PageHeader } from "@/components/ui/misc";
import { Ledger } from "@/components/member/section";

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

      <div className="space-y-16 sm:space-y-24">
        <Part title="Your details" description="Ask a library administrator to change any of these.">
          <Ledger
            rows={[
              ["Username", user.username],
              ["Email", <Contact key="e" value={user.email} verified={user.emailVerified} />],
              ["Phone", <Contact key="p" value={phone} verified={user.phoneVerified} />],
              ["Country", user.country || <span className="text-muted">Not given</span>],
            ]}
          />
        </Part>

        <Part title="Password" description="We’ll email you a link to set a new one. Changing it signs you out on every device.">
          <Button variant="secondary" loading={reset.isPending} onClick={() => reset.mutate()}>
            Email me a reset link
          </Button>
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

/** Heading and explanation on the left, what you can do about it on the right. */
function Part({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-x-20 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <div>
        <h2 className="font-display text-[2.25rem] leading-none text-ink sm:text-5xl">{title}</h2>
        <p className="mt-4 max-w-[38ch] leading-relaxed text-muted">{description}</p>
      </div>
      <div className="lg:pt-2">{children}</div>
    </section>
  );
}

function Contact({ value, verified }: { value: string | null; verified: boolean | null }) {
  if (!value) return <span className="text-muted">Not given</span>;
  return (
    <span className="flex flex-col items-end gap-x-4 sm:flex-row sm:items-baseline">
      {value}
      {verified !== null && <span className={verified ? "text-sm text-ok" : "text-sm text-warn"}>{verified ? "Verified" : "Not verified"}</span>}
    </span>
  );
}
