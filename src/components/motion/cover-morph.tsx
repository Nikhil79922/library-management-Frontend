"use client";

import { useEffect, useRef, useState, ViewTransition } from "react";
import { flushSync } from "react-dom";

/*
 * A clicked cover travels to its place on the book's page. Only the cover that was clicked is named,
 * because the same book can be on screen twice and a view transition can't have duplicate names.
 */
let release: (() => void) | undefined;

const nameFor = (bookId: number) => `cover-${bookId}`;

/** The cover in a list. Must sit inside the link that opens the book. */
export function CoverSource({ bookId, children, className }: { bookId: number; children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const link = ref.current?.closest("a");
    if (!link) return;
    const off = () => setActive(false);
    const onClick = () => {
      if (release !== off) release?.();
      release = off;
      // Before the navigation starts, so the name is on the page the browser takes its picture of.
      flushSync(() => setActive(true));
    };
    link.addEventListener("click", onClick, true);
    return () => link.removeEventListener("click", onClick, true);
  }, []);

  return (
    <ViewTransition name={active ? nameFor(bookId) : undefined} share="cover" default="none">
      <div ref={ref} className={className}>
        {children}
      </div>
    </ViewTransition>
  );
}

/** The cover on the book's own page. */
export function CoverTarget({ bookId, children }: { bookId: number; children: React.ReactNode }) {
  return (
    <ViewTransition name={nameFor(bookId)} share="cover" default="none">
      <div>{children}</div>
    </ViewTransition>
  );
}
