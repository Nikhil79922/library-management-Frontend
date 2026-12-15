"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Logo, Mark, ThemeToggle } from "@/components/brand";
import { BookCover } from "@/components/book/book-cover";
import { SpineWall } from "@/components/landing/spine-wall";
import { Lamp } from "@/components/motion/lamp";
import { LibraryCard } from "@/components/member/library-card";
import { cn } from "@/lib/utils";
import { useCardName } from "./card-name";

/*
 * The sign-in and joining pages' brand moment: the reading room at night (the landing's shelves under the
 * lamp) and, in the pool of light, a few books standing behind the library card. Signing in shows the
 * card's back; joining turns it over to the front, where the name being typed appears.
 *
 * Each size gets its own version: a full-height panel beside the form on laptops and up, a band above the
 * form on tablets, and a compact band that carries the header on phones (with the card's edge under it
 * while registering), so the form still starts above the fold.
 *
 * The card's cloth and foil colours are its own (see .library-card--live in globals.css): it is an object
 * and looks the same in either theme. The books are scenery, like the spine wall: public-domain titles.
 */

export type Scene = "join" | "return";

/** Titles are given line by line, so the big sizes break where the sense does. */
const COPY: Record<Scene, { title: [string, string]; body: string }> = {
  return: {
    title: ["Every shelf,", "one membership."],
    body: "Join a plan, borrow from the whole catalogue, and keep your loans, renewals and fines in one place.",
  },
  join: {
    title: ["A library card with", "your name on it."],
    body: "Create your account and confirm your email and phone. Then choose a plan and start borrowing.",
  },
};

const BOOKS = [
  { title: "Gitanjali", author: "Rabindranath Tagore", seed: "folio-gitanjali-2" },
  { title: "Middlemarch", author: "George Eliot", seed: "folio-middlemarch-7" },
  { title: "Persuasion", author: "Jane Austen", seed: "folio-persuasion-1" },
];

const settle = [0.16, 1, 0.3, 1] as const;

/* ---------------- Laptops and up: the panel ---------------- */

export function BrandPanel({ scene }: { scene: Scene }) {
  return (
    <aside className="sticky top-0 hidden h-dvh p-3 lg:block" aria-hidden="true">
      <Lamp className="h-full rounded-xl ring-1 ring-white/[0.06]" rest={[0.5, 0.34]}>
        <SpineWall rows={5} className="opacity-50" />
        {/* The desk the books stand on, and room for the caption: the shelves fall away into it. */}
        <div className="absolute inset-x-0 bottom-0 z-[1] h-[52%] bg-linear-to-t from-paper via-paper/92 to-transparent" />
        <div className="absolute inset-0 z-10 flex flex-col px-10 pb-10 pt-12 xl:px-16 xl:pb-16 2xl:px-20">
          <div className="flex min-h-0 flex-1 items-center justify-center pb-8">
            <StillLife scene={scene} className="w-[min(32rem,50vh,100%)] 2xl:w-[min(36rem,52vh,100%)]" />
          </div>
          <Caption
            scene={scene}
            breakLines
            className="max-w-[36rem] 2xl:max-w-[42rem]"
            titleClassName="mt-6 text-[2.5rem] leading-[1.08] xl:text-[3.25rem] 2xl:text-[3.75rem]"
            bodyClassName="mt-4 text-base leading-7 xl:text-[1.0625rem]"
          />
        </div>
      </Lamp>
    </aside>
  );
}

/* ---------------- Tablets held upright: a band above the form ---------------- */

export function BrandBand({ scene }: { scene: Scene }) {
  return (
    <section className="mt-6 hidden md:block lg:hidden" aria-hidden="true">
      <Lamp className="h-[22rem] rounded-xl ring-1 ring-white/[0.06]" rest={[0.72, 0.5]}>
        <SpineWall rows={1} className="opacity-50" />
        <div className="absolute inset-0 z-[1] bg-linear-to-r from-paper via-paper/88 to-paper/10" />
        <div className="absolute inset-0 z-10 flex items-center gap-8 pl-9 pr-10">
          <Caption
            scene={scene}
            className="min-w-0 flex-1"
            titleClassName="mt-5 text-[1.75rem] leading-[1.12]"
            bodyClassName="mt-3 text-[0.9375rem] leading-6"
          />
          <StillLife scene={scene} books={2} className="w-[20.5rem] shrink-0" />
        </div>
      </Lamp>
    </section>
  );
}

/* ---------------- Phones: the header in a compact band ---------------- */

export function PhoneTop({ scene }: { scene: Scene }) {
  const join = scene === "join";
  return (
    <div className="relative -mx-3 md:hidden">
      <div aria-hidden="true">
        <Lamp className="h-[8.5rem] rounded-xl ring-1 ring-white/[0.06]" rest={[0.7, 0.5]}>
          <SpineWall rows={1} className="opacity-60" />
          <div className="absolute inset-0 z-[1] bg-linear-to-t from-paper via-paper/70 to-paper/30" />
          {!join && (
            <p className="absolute inset-x-5 bottom-4 z-10 text-balance font-heading text-[1.3125rem] font-semibold leading-[1.15] tracking-[-0.015em] text-ink">
              {COPY.return.title.join(" ")}
            </p>
          )}
        </Lamp>
      </div>
      {/*
        The header sits over the band but outside its forced-dark box, so the theme switch still shows the
        icon for the page's real theme. `dark` on the logo alone gives it the light ink of the band.
      */}
      <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between py-1.5 pl-4 pr-2">
        <span className="dark">
          <Logo />
        </span>
        <ThemeToggle className="text-white/80 hover:bg-white/10 hover:text-white" />
      </header>
      {join && <CardStrip className="relative z-20 mx-3 -mt-8" />}
    </div>
  );
}

/* ---------------- Pieces ---------------- */

/** A brass hairline, one line in the heading face and one plain sentence; fades when the scene changes. */
function Caption({
  scene,
  breakLines = false,
  className,
  titleClassName,
  bodyClassName,
}: {
  scene: Scene;
  /** Set the title on its two given lines (wide enough for them); otherwise it wraps where it fits. */
  breakLines?: boolean;
  className?: string;
  titleClassName?: string;
  bodyClassName?: string;
}) {
  const copy = COPY[scene];
  return (
    <div className={className}>
      <span className="block h-px w-12 bg-brass" />
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={scene}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0, transition: { duration: 0.45, ease: settle } }}
          exit={{ opacity: 0, y: -4, transition: { duration: 0.14 } }}
        >
          <p className={cn("text-balance font-heading font-semibold tracking-[-0.02em] text-ink", titleClassName)}>
            {breakLines
              ? copy.title.map((line) => (
                  <span key={line} className="block">
                    {line}
                  </span>
                ))
              : copy.title.join(" ")}
          </p>
          <p className={cn("max-w-[46ch] text-ink-soft", bodyClassName)}>{copy.body}</p>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/**
 * Books standing in the light with the library card leaning in front of them. They come up one after
 * another when the page opens (the scene's one entrance); after that only the card moves, turning over
 * between signing in and joining. Under reduced motion everything is simply there.
 */
function StillLife({ scene, books = 3, className }: { scene: Scene; books?: 2 | 3; className?: string }) {
  const reduce = useReducedMotion();
  const name = useCardName();
  // The server can't know the reduced-motion preference, so the starting pose is the same for everyone
  // (no hydration mismatch); under reduced motion the books are simply put in place at once.
  const rise = (delay: number) => ({
    initial: { opacity: 0, y: 28 },
    animate: { opacity: 1, y: 0 },
    transition: reduce ? { duration: 0 } : { duration: 1, ease: settle, delay },
  });
  // Where each book stands, as fractions of the card's width, so the group scales as one.
  const stands =
    books === 3
      ? ["left-[4%] top-[2%] w-[27%] -rotate-[7deg]", "left-[35%] top-0 w-[25%] rotate-[1.5deg]", "right-[3%] top-[5%] w-[27%] rotate-[6deg]"]
      : ["left-[10%] top-[4%] w-[30%] -rotate-[6deg]", "right-[8%] top-0 w-[30%] rotate-[5deg]"];

  return (
    <div className={cn("relative", className)}>
      {/* Room above the card for the books (sized by the group's own width, unlike a % padding). */}
      <div className="aspect-[3/1]" />
      {/* A soft pool of shadow on the desk under the group. */}
      <span className="absolute inset-x-[6%] -bottom-6 h-12 rounded-[50%] bg-black/60 blur-2xl" />
      {stands.map((stand, i) => {
        const book = BOOKS[books === 3 ? i : i * 2];
        return (
          <motion.div key={book.title} {...rise(0.05 + i * 0.09)} className={cn("absolute origin-bottom", stand)}>
            <BookCover title={book.title} author={book.author} seed={book.seed} />
          </motion.div>
        );
      })}
      <CardStage front={scene === "join"} name={name} delay={0.3} />
    </div>
  );
}

/**
 * The card itself: front (the member's name) and back (the foil mark), turning over with the scene. The
 * entrance (fade and rise) is on the outer box: opacity below 1 on the turning box would flatten its 3D
 * space for the length of the fade and show the front's lettering mirrored through the back.
 */
function CardStage({ front, name, delay = 0 }: { front: boolean; name: string; delay?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className="relative [perspective:1800px]"
      initial={{ opacity: 0, y: 36 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reduce ? { duration: 0 } : { opacity: { duration: 0.5, ease: "easeOut", delay }, y: { duration: 1, ease: settle, delay } }
      }
    >
      <motion.div
        className="relative aspect-[1.586] [transform-style:preserve-3d]"
        initial={{ rotateY: front ? 0 : 180, rotateZ: -4 }}
        animate={{ rotateY: front ? 0 : 180, rotateZ: -2.5 }}
        transition={reduce ? { duration: 0 } : { duration: 1.1, ease: settle }}
      >
        <LibraryCard
          name={name || "Your name"}
          state="active"
          className="absolute inset-0 max-w-none [backface-visibility:hidden]"
        />
        <CardBack className="absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)]" />
      </motion.div>
    </motion.div>
  );
}

/** The back of the card: the cloth, a blind-stamped frame and the foil mark. */
function CardBack({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "library-card--live isolate flex select-none flex-col items-center justify-center overflow-hidden rounded-2xl text-[#f3efe2]",
        className,
      )}
    >
      <span className="absolute inset-3 rounded-[10px] border border-[#d9bf7c]/30" />
      <Mark className="size-[18%] max-w-11 text-[#e3cf98]" />
      <span className="library-card__foil mt-3 font-heading text-[clamp(1.375rem,2.4vw,1.875rem)] font-semibold leading-none tracking-[-0.01em]">
        Folio
      </span>
      <span className="absolute inset-x-0 bottom-[9%] text-center text-[0.8125rem] font-medium text-[#e3cf98]/75">Library card</span>
    </div>
  );
}

/**
 * The card's edge, for phones while registering: one line of cloth with the name as it's typed and the
 * card's own label (the wordmark is already in the band above). It hangs from the bottom of the phone band,
 * 56px tall, so the first fields stay in view.
 */
function CardStrip({ className }: { className?: string }) {
  const name = useCardName();
  return (
    <div
      aria-hidden="true"
      className={cn(
        "library-card--live flex h-14 items-center justify-between gap-4 overflow-hidden rounded-xl px-4 text-[#f3efe2]",
        className,
      )}
    >
      <span
        className={cn(
          "min-w-0 truncate font-heading text-[1.125rem] font-semibold leading-none tracking-[-0.01em]",
          !name && "font-normal opacity-60",
        )}
      >
        {name || "Your name"}
      </span>
      <span className="shrink-0 text-[0.8125rem] font-medium text-[#e3cf98]/90">Library card</span>
    </div>
  );
}
