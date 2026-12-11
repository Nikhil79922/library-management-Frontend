"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { refreshSession } from "@/lib/api/client";
import { setSession, userFromToken } from "@/lib/auth/session";
import { ButtonLink } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { AuthHeading } from "@/components/auth/auth-bits";

/**
 * Google sign-in lands here.
 *  success: /oauth2/callback#accessToken=<JWT>  (refresh cookie set by the backend)
 *  failure: /oauth2/callback?error=google_authentication_failed
 */
export default function OAuthCallbackPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [failed, setFailed] = useState(false);
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    const query = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const token = hash.get("accessToken");
    // Never leave the token in the address bar or history.
    window.history.replaceState(null, "", "/oauth2/callback");

    if (query.get("error") || !token) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFailed(true);
      return;
    }

    (async () => {
      queryClient.clear();
      // The refresh cookie gives us the full profile; fall back to token claims.
      const ok = await refreshSession();
      if (!ok) {
        const user = userFromToken(token);
        if (!user) return setFailed(true);
        setSession({ accessToken: token, user });
      }
      router.replace("/dashboard");
    })();
  }, [queryClient, router]);

  if (failed) {
    return (
      <>
        <AuthHeading
          title="Google sign-in didn't finish"
          description="Your Google account couldn't be used to sign in. It needs a verified email, and the account must be enabled. Try again or use another method."
        />
        <div className="flex flex-col gap-3">
          <ButtonLink href="/login" size="lg">
            Back to sign in
          </ButtonLink>
        </div>
      </>
    );
  }

  return (
    <div className="flex flex-col items-center gap-4 py-10 text-center" role="status">
      <Spinner className="size-6 text-accent" />
      <p className="text-muted">Signing you in…</p>
    </div>
  );
}
