"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * Run `onHide` when this screen is hidden or unmounted.
 *
 * With Cache Components, Next.js keeps up to three visited routes mounted but
 * hidden (React `<Activity mode="hidden">`, i.e. `display: none`) instead of
 * unmounting them. For auth screens that means a typed password or one-time code
 * would stay in the DOM after sign-in, and a "busy" flag set just before a
 * successful redirect would still be set when the visitor comes back. Layout
 * effect cleanups run synchronously when Activity hides a subtree, so this is the
 * place to wipe that state (see the "Preserving UI state" guide in the Next docs).
 */
export function useOnHide(onHide: () => void) {
  const latest = useRef(onHide);
  useLayoutEffect(() => {
    latest.current = onHide;
  });
  useLayoutEffect(() => () => latest.current(), []);
}
