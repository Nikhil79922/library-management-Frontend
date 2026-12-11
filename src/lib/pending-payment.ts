"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { PaymentGateway, PaymentOrder, UserResponse } from "@/lib/api/types";
import { useSession } from "@/lib/auth/use-session";

/*
 * Remembers a payment that was started but not finished.
 *
 * The API can't list a member's pending payment: GET /subscriptions/me returns active plans only, yet
 * subscribing again while one is pending is refused. So the payment page's address is kept in this
 * browser, per member, for as long as the backend keeps it open (30 minutes unless the library says
 * otherwise). A payment that still arrives after that is credited, or refunded if it's no longer needed.
 */

export type PendingKind = "membership" | "fine";

export interface PendingPayment {
  kind: PendingKind;
  /** Membership only. */
  subscriptionId?: number;
  planName?: string;
  amount?: number;
  currency?: string;
  /** Null until the gateway order exists (subscribing worked but the order failed or is on its way). */
  paymentId: number | null;
  transactionId: string | null;
  gateway: PaymentGateway | null;
  paymentUrl: string | null;
  /** When the payment order was created, in epoch milliseconds. */
  createdAt: number;
  /** How long the payment page stays open. */
  minutes?: number;
  /** Pays only part of a fine. */
  part?: boolean;
}

type Records = Partial<Record<PendingKind, PendingPayment>>;

const PREFIX = "donrifa-pending-payment:";
const DEFAULT_MINUTES = 30;
const closesAt = (p: PendingPayment) => p.createdAt + (p.minutes ?? DEFAULT_MINUTES) * 60_000;

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function storageKey(user: Pick<UserResponse, "id" | "username"> | null) {
  return user ? `${PREFIX}${user.id ?? user.username}` : null;
}

function readRaw(key: string | null) {
  if (!key) return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function parse(raw: string | null): Records {
  if (!raw) return {};
  try {
    const value = JSON.parse(raw) as Records;
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}

function write(key: string, records: Records) {
  try {
    if (Object.keys(records).length) localStorage.setItem(key, JSON.stringify(records));
    else localStorage.removeItem(key);
  } catch {
    /* storage blocked: the payment still works, it just can't be picked up again */
  }
  emit();
}

/** Drop what other members left behind on a shared browser: their payment links are not ours to keep. */
function purgeOthers(key: string) {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX) && k !== key) localStorage.removeItem(k);
  } catch {
    /* storage blocked */
  }
}

/** An order the backend has already cancelled. Without an order there is nothing for it to cancel, so nothing expires. */
function isExpired(p: PendingPayment, now: number) {
  return p.paymentUrl !== null && now > closesAt(p);
}

/** Gateways are always https. Plain http is allowed for localhost only, for development. */
export function isSafePaymentUrl(value: string | null | undefined): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || (url.protocol === "http:" && url.hostname === "localhost");
  } catch {
    return false;
  }
}

export function fromOrder(
  base: Pick<PendingPayment, "kind" | "subscriptionId" | "planName" | "minutes" | "part">,
  order: PaymentOrder,
): PendingPayment {
  return {
    ...base,
    amount: order.amount,
    currency: order.currency,
    paymentId: order.paymentId,
    transactionId: order.transactionId,
    gateway: order.paymentGateway,
    paymentUrl: order.paymentUrl,
    createdAt: Date.now(),
  };
}

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const every = setInterval(tick, intervalMs);
    return () => {
      clearTimeout(first);
      clearInterval(every);
    };
  }, [intervalMs]);
  return now;
}

/** The signed-in member's unfinished payments, with ways to save and forget them. */
export function usePendingPayments() {
  const { user } = useSession();
  const key = storageKey(user);
  const raw = useSyncExternalStore(
    subscribe,
    () => readRaw(key),
    () => null,
  );
  const now = useNow(20_000);

  useEffect(() => {
    if (key) purgeOthers(key);
  }, [key]);

  const records = useMemo(() => {
    const live: Records = {};
    for (const p of Object.values(parse(raw))) if (p && !isExpired(p, now)) live[p.kind] = p;
    return live;
  }, [raw, now]);

  const save = useCallback(
    (p: PendingPayment) => {
      if (key) write(key, { ...parse(readRaw(key)), [p.kind]: p });
    },
    [key],
  );
  const clear = useCallback(
    (kind: PendingKind) => {
      if (!key) return;
      const next = parse(readRaw(key));
      if (!next[kind]) return;
      delete next[kind];
      write(key, next);
    },
    [key],
  );

  const minutesLeft = useCallback(
    (p: PendingPayment) => Math.min(p.minutes ?? DEFAULT_MINUTES, Math.max(1, Math.ceil((closesAt(p) - now) / 60_000))),
    [now],
  );

  return { membership: records.membership ?? null, fine: records.fine ?? null, save, clear, minutesLeft };
}
