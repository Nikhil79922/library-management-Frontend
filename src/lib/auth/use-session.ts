"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { CURTAIN, coverPage } from "@/components/motion/curtain";
import { authApi } from "@/lib/api/endpoints";
import { ApiError, errorMessage } from "@/lib/api/client";
import type { AuthResponse } from "@/lib/api/types";
import { isAdmin, clearSession, markSignedOut, sessionStore, setSession } from "./session";

/**
 * sonner is loaded on demand (the Toaster mounts lazily in Providers and replays queued toasts),
 * so this module, which nearly every page imports for useSession, doesn't put it in first-load JS.
 */
const toast = () => import("sonner").then((m) => m.toast);

export function useSession() {
  const state = useSyncExternalStore(sessionStore.subscribe, sessionStore.getSnapshot, sessionStore.getServerSnapshot);
  // Stable while the snapshot is unchanged, so it is safe in dependency arrays and memo props.
  return useMemo(() => ({ ...state, canManage: isAdmin(state.user?.role) }), [state]);
}

export function useSignIn() {
  const router = useRouter();
  const queryClient = useQueryClient();
  return useCallback(
    async (auth: AuthResponse, next = "/dashboard") => {
      await coverPage();
      queryClient.clear();
      setSession(auth);
      router.replace(next, CURTAIN);
    },
    [queryClient, router],
  );
}

export function useSignOut() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const signOut = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      /* Cookie is cleared server-side even on partial failure; always clear locally. */
    }
    await coverPage();
    markSignedOut();
    clearSession();
    queryClient.clear();
    router.replace("/login", CURTAIN);
    void toast().then((t) => t.success("Signed out"));
  }, [queryClient, router]);

  const signOutEverywhere = useCallback(async () => {
    try {
      const revoked = await authApi.logoutAll();
      await coverPage();
      markSignedOut();
      clearSession();
      queryClient.clear();
      router.replace("/login", CURTAIN);
      void toast().then((t) =>
        t.success("Signed out of all devices", {
          description: `${revoked} active session${revoked === 1 ? "" : "s"} ended.`,
        }),
      );
    } catch (err) {
      // 409: the backend found no active refresh tokens, so there was nothing left to end. Still sign out here.
      if (err instanceof ApiError && err.status === 409) {
        markSignedOut();
        clearSession();
        queryClient.clear();
        router.replace("/login", CURTAIN);
        return;
      }
      void toast().then((t) => t.error(errorMessage(err)));
    }
  }, [queryClient, router]);

  return { signOut, signOutEverywhere };
}
