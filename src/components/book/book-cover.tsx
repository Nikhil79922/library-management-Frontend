"use client";

import { useState } from "react";
import { bindingFor, coverVariant } from "@/lib/cover";
import { cn } from "@/lib/utils";

interface BookCoverProps {
  title: string;
  author: string;
  genre?: string | null;
  seed?: string;
  coverImageUrl?: string | null;
  className?: string;
  /** Lift by 2px on hover or keyboard focus of a parent `.group`. */
  interactive?: boolean;
  priority?: boolean;
}

/**
 * A cloth-bound cover. Uses the book's own cover image when one is set and loads;
 * otherwise generates a deterministic binding from the title and ISBN.
 * Typography scales with the cover via container-query units.
 */
export function BookCover({ title, author, genre, seed, coverImageUrl, className, interactive, priority }: BookCoverProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const key = seed ?? `${title}|${author}`;
  const b = bindingFor(key);
  const variant = coverVariant(key);
  const showImage = !!coverImageUrl && failedUrl !== coverImageUrl;

  return (
    <div
      className={cn(
        "@container relative aspect-[2/3] w-full overflow-hidden rounded-[2px_4px_4px_2px] shadow-book",
        // A book taken a hair off the shelf: 2px up, its shadow a little longer. Nothing turns or tilts.
        interactive &&
          "transition-[translate,box-shadow] duration-300 ease-settle group-hover:-translate-y-0.5 group-hover:shadow-[0_2px_3px_rgba(21,32,27,0.12),0_16px_30px_-14px_rgba(21,32,27,0.55)] group-focus-visible:-translate-y-0.5 dark:group-hover:shadow-[0_1px_0_rgba(255,255,255,0.05),0_18px_34px_-14px_rgba(0,0,0,0.95)]",
        className,
      )}
      style={{ backgroundColor: b.cloth, color: b.ink }}
      role="img"
      aria-label={`Cover of ${title} by ${author}`}
    >
      {showImage ? (
        // Arbitrary admin-supplied hosts: a plain <img> avoids next/image remotePatterns allow-listing.
        // The image fades in over the cloth once decoded rather than popping in. `data-loaded` is set on the
        // DOM directly; the ref covers images that finished loading (from cache) before React attached onLoad.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={coverImageUrl}
          src={coverImageUrl!}
          alt=""
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          fetchPriority={priority ? "high" : "auto"}
          width={400}
          height={600}
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-300 ease-out data-loaded:opacity-100"
          ref={(el) => {
            if (el?.complete && el.naturalWidth > 0) el.dataset.loaded = "";
          }}
          onLoad={(e) => {
            e.currentTarget.dataset.loaded = "";
          }}
          onError={() => setFailedUrl(coverImageUrl!)}
        />
      ) : (
        // The wrapper's aria-label already names the cover; the face itself is decorative.
        <div aria-hidden="true" className="contents">
          <GeneratedFace title={title} author={author} genre={genre} variant={variant} foil={b.foil} />
        </div>
      )}

      {/* Cloth weave texture */}
      {!showImage && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.12]"
          style={{
            backgroundImage:
              "repeating-linear-gradient(0deg, rgba(255,255,255,.35) 0 1px, transparent 1px 3px), repeating-linear-gradient(90deg, rgba(0,0,0,.35) 0 1px, transparent 1px 3px)",
          }}
        />
      )}
      {/* Spine hinge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-[7%]"
        style={{
          background:
            "linear-gradient(90deg, rgba(0,0,0,.28) 0%, rgba(0,0,0,.08) 55%, rgba(255,255,255,.14) 70%, rgba(0,0,0,.06) 100%)",
        }}
      />
      {/* Soft top light */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: "linear-gradient(160deg, rgba(255,255,255,.10) 0%, transparent 40%, rgba(0,0,0,.12) 100%)" }}
      />
    </div>
  );
}

/**
 * The cover as an object: the book turned a little on its stand so its spine shows, with the thickness of
 * its boards and a shadow where it meets the surface. For the one large cover on a book's page.
 */
export function BookObject({ className, ...cover }: Omit<BookCoverProps, "interactive">) {
  const b = bindingFor(cover.seed ?? `${cover.title}|${cover.author}`);
  return (
    <div className={cn("relative [perspective:2400px]", className)}>
      {/* Where the book meets the surface it stands on. */}
      <div aria-hidden="true" className="absolute inset-x-[4%] -bottom-[2.5%] h-[7%] rounded-[50%] bg-[#0b1410]/35 blur-xl dark:bg-black/70" />
      <div className="relative [transform-style:preserve-3d] [transform:rotateY(20deg)]">
        {/* The spine, at right angles to the cover: cloth over the boards, with its foil bands. */}
        <div
          aria-hidden="true"
          className="absolute inset-y-0 left-0 w-[9%] origin-left [transform:rotateY(90deg)]"
          style={{
            backgroundColor: b.cloth,
            backgroundImage: `linear-gradient(90deg, rgba(0,0,0,.42), rgba(0,0,0,.22) 60%, rgba(0,0,0,.34)), linear-gradient(${b.foil}, ${b.foil}) 50% 9% / 60% 1px no-repeat, linear-gradient(${b.foil}, ${b.foil}) 50% 91% / 60% 1px no-repeat`,
          }}
        />
        <BookCover {...cover} className="shadow-[0_1px_2px_rgba(11,20,16,0.18),0_30px_50px_-24px_rgba(11,20,16,0.7)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.5),0_30px_50px_-20px_rgba(0,0,0,0.95)]" />
      </div>
    </div>
  );
}

function GeneratedFace({
  title,
  author,
  genre,
  variant,
  foil,
}: {
  title: string;
  author: string;
  genre?: string | null;
  variant: number;
  foil: string;
}) {
  const long = title.length > 38;
  // Sizes are in cqw (hundredths of the cover's width). A long single word, "Frankenstein" or "Middlemarch",
  // steps the title down until it fits its measure instead of being cut off at the edge.
  const longestWord = Math.max(...title.split(/\s+/).map((w) => w.length));
  const fit = (size: number, measure: number) => ({ fontSize: `${Math.min(size, measure / (Math.max(longestWord, 1) * 0.58)).toFixed(2)}cqw` });

  if (variant === 1) {
    return (
      <div className="absolute inset-0 flex flex-col justify-between py-[9cqw] pl-[14cqw] pr-[9cqw]">
        <p className="text-[6.5cqw] font-medium tracking-[0.02em] opacity-85 line-clamp-1">{author}</p>
        <div>
          <div className="mb-[4cqw] h-px w-[26cqw]" style={{ background: foil }} />
          <p className={cn("-mb-[0.2em] pb-[0.2em] font-display leading-[1.02]", long ? "line-clamp-5" : "line-clamp-4")} style={fit(long ? 11 : 14, 77)}>
            {title}
          </p>
          {genre && <p className="mt-[4cqw] text-[5.5cqw] italic opacity-75 font-display line-clamp-1">{genre}</p>}
        </div>
      </div>
    );
  }

  if (variant === 2) {
    return (
      <div className="absolute inset-0 flex flex-col items-center px-[10cqw] pb-[9cqw] pt-[16cqw] text-center">
        {/* Pasted paper label */}
        <div className="w-full rounded-[2px] bg-[#f4f1e8] px-[6cqw] py-[7cqw] text-[#1d2420] shadow-[0_1px_2px_rgba(0,0,0,.25)]">
          <p className={cn("-mb-[0.2em] pb-[0.2em] font-display leading-[1.05]", long ? "line-clamp-5" : "line-clamp-4")} style={fit(long ? 9.5 : 11.5, 68)}>
            {title}
          </p>
          <div className="mx-auto my-[4cqw] h-px w-[18cqw] bg-[#1d2420]/40" />
          <p className="font-display text-[6.5cqw] font-normal italic tracking-normal line-clamp-2">{author}</p>
        </div>
        {genre && <p className="mt-auto font-display text-[6cqw] italic opacity-80 line-clamp-1">{genre}</p>}
      </div>
    );
  }

  return (
    <div className="absolute inset-[6cqw] left-[11cqw] flex flex-col items-center border px-[6cqw] py-[9cqw] text-center" style={{ borderColor: `${foil}aa` }}>
      <p className={cn("-mb-[0.2em] pb-[0.2em] font-display leading-[1.06]", long ? "line-clamp-6" : "line-clamp-5")} style={fit(long ? 10 : 12.5, 70)}>
        {title}
      </p>
      <svg viewBox="0 0 40 8" className="my-[5cqw] w-[22cqw]" aria-hidden="true">
        <path d="M0 4h15M25 4h15" stroke={foil} strokeWidth="1" />
        <circle cx="20" cy="4" r="2" fill={foil} />
      </svg>
      <p className="text-[6cqw] tracking-[0.02em] opacity-90 line-clamp-2">{author}</p>
      {genre && (
        <p className="mt-auto font-display text-[5.5cqw] italic line-clamp-1" style={{ color: foil }}>
          {genre}
        </p>
      )}
    </div>
  );
}
