"use client";

import { useSyncExternalStore } from "react";

/*
 * The name typed on the registration form, shared with the library card in the auth layout's panel
 * (the form lives in the page, the card in the layout). A tiny store rather than a context, so the
 * layout stays a server component and only the card re-renders while someone types.
 */
let current = "";
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setCardName(name: string) {
  const next = name.trim().replace(/\s+/g, " ");
  if (next === current) return;
  current = next;
  for (const l of listeners) l();
}

/** The name to show on the card: what has been typed so far, or "" before anything is. */
export function useCardName() {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => "",
  );
}
