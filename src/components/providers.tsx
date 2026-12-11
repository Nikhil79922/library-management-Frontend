"use client";

import { useEffect, useState, type ComponentType } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import type { ToasterProps } from "sonner";
import { Curtain } from "@/components/motion/curtain";
import { SmoothScroll } from "@/components/motion/smooth-scroll";
import { ApiError, refreshSession } from "@/lib/api/client";
import { clearSession, hasSessionHint, sessionStore, syncSessionAcrossTabs } from "@/lib/auth/session";
import { applyQueryDefaults, staleTimes } from "@/lib/query-config";

const toasterOptions: ToasterProps = {
  position: "bottom-right",
  mobileOffset: { bottom: "max(16px, env(safe-area-inset-bottom))" },
  toastOptions: {
    classNames: {
      toast: "!bg-surface !text-ink !border !border-rule !shadow-pop !rounded-lg !font-sans",
      description: "!text-muted",
      actionButton: "!bg-accent !text-on-accent",
    },
  },
};

/**
 * Toasts only ever follow an interaction, so the Toaster stays off the critical path: its chunk
 * loads after hydration (sonner replays toasts raised before it subscribes). An effect is used
 * rather than `next/dynamic({ ssr: false })`, whose client-render bailout trips the dev-time
 * instant-navigation validation.
 */
function LazyToaster() {
  const [Toaster, setToaster] = useState<ComponentType<ToasterProps> | null>(null);
  useEffect(() => {
    let alive = true;
    void import("sonner").then((m) => {
      if (alive) setToaster(() => m.Toaster);
    });
    return () => {
      alive = false;
    };
  }, []);
  return Toaster ? <Toaster {...toasterOptions} /> : null;
}

let bootstrapped = false;

/**
 * Restore the session once per page load from the HttpOnly refresh cookie.
 * Runs when this module first evaluates in the browser (as hydration starts), so the refresh
 * request is already in flight while React hydrates instead of starting after the first commit.
 */
function bootstrapSession() {
  if (typeof window === "undefined" || bootstrapped) return;
  bootstrapped = true;
  // The OAuth callback exchanges the cookie itself (a fresh Google sign-in has no hint yet).
  if (window.location.pathname.startsWith("/oauth2/")) return;
  if (sessionStore.getSnapshot().status !== "loading") return;
  // No hint means this browser never signed in (or signed out since): there is no cookie to
  // exchange, so skip a request that could only come back 400.
  if (hasSessionHint()) void refreshSession();
  else clearSession({ keepHint: true });
}
bootstrapSession();

function makeQueryClient() {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: staleTimes.default,
        refetchOnWindowFocus: false,
        retry: (count, err) => {
          if (err instanceof ApiError && err.status >= 400 && err.status < 500) return false;
          return count < 2;
        },
      },
      mutations: { retry: false },
    },
  });
  applyQueryDefaults(client);
  return client;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(makeQueryClient);

  // Signing out in another tab removes the hint there; follow it here and drop cached data.
  useEffect(() => syncSessionAcrossTabs(() => queryClient.clear()), [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        {children}
        <Curtain />
        <SmoothScroll />
        <LazyToaster />
      </MotionConfig>
    </QueryClientProvider>
  );
}
