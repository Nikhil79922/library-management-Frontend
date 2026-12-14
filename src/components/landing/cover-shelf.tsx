"use client";

import { useEffect, useRef } from "react";
import { BookCover } from "@/components/book/book-cover";
import { cn } from "@/lib/utils";

/** Public-domain works, face out, as a bookshop would stand them. Scenery: none of them is a claim about the catalogue. */
const BOOKS: Array<[title: string, author: string, size: "s" | "m" | "l"]> = [
  ["Anna Karenina", "Leo Tolstoy", "l"],
  ["Walden", "Henry David Thoreau", "s"],
  ["Jane Eyre", "Charlotte Brontë", "m"],
  ["Meditations", "Marcus Aurelius", "s"],
  ["Kim", "Rudyard Kipling", "m"],
  ["Frankenstein", "Mary Shelley", "l"],
  ["Candide", "Voltaire", "s"],
  ["Don Quixote", "Miguel de Cervantes", "l"],
  ["Dracula", "Bram Stoker", "m"],
  ["The Iliad", "Homer", "s"],
  ["Wuthering Heights", "Emily Brontë", "m"],
  ["Little Women", "Louisa May Alcott", "l"],
];

const WIDTH = { s: "w-[6.75rem] sm:w-[9rem] lg:w-[10.5rem]", m: "w-[7.5rem] sm:w-[10rem] lg:w-[11.75rem]", l: "w-[8.25rem] sm:w-[11rem] lg:w-[13rem]" };

/**
 * A long shelf of covers standing on a ledge, wider than any screen. As the shelf passes through the screen it
 * drifts a little sideways, the way a shelf slides by as you walk along it. Still under reduced motion.
 */
export function CoverShelf({ className }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    const books = row.current;
    if (!el || !books || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let revert = () => {};
    let cancelled = false;
    void Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(([{ gsap }, { ScrollTrigger }]) => {
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);
      const ctx = gsap.context(() => {
        // Never further than the shelf has to give, and never more than half a screen.
        const travel = () => Math.min(Math.max(0, books.scrollWidth - el.clientWidth), el.clientWidth * 0.5);
        gsap.fromTo(
          books,
          { x: () => -travel() * 0.15 },
          { x: () => -travel() * 0.85, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: 0.8, invalidateOnRefresh: true } },
        );
      });
      revert = () => ctx.revert();
    });
    return () => {
      cancelled = true;
      revert();
    };
  }, []);

  return (
    <div ref={box} aria-hidden="true" className={cn("relative", className)}>
      <div className="overflow-hidden">
        <div ref={row} className="flex w-max items-end gap-4 px-5 sm:gap-6 sm:px-8 lg:gap-8">
          {BOOKS.map(([title, author, size]) => (
            <div key={title} className={cn("shrink-0", WIDTH[size])}>
              <BookCover title={title} author={author} seed={`shelf-${title}`} className="shadow-[0_1px_2px_rgba(21,32,27,.12),0_22px_32px_-18px_rgba(21,32,27,.55)]" />
            </div>
          ))}
        </div>
      </div>
      {/* The ledge they stand on: a board with a hairline of brass along its front edge. */}
      <div className="relative h-5 border-y border-t-brass/60 border-b-rule-strong bg-sunk sm:h-6" />
    </div>
  );
}
