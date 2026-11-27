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
  /** Lift slightly on hover of a parent `.group`. */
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
        "@container relative aspect-[2/3] w-full overflow-hidden rounded-[3px_6px_6px_3px] shadow-book",
        interactive && "transition-transform duration-300 ease-out group-hover:-translate-y-1 group-hover:rotate-[-0.6deg]",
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
          className="pointer-events-none absolute inset-0 opacity-[0.18] mix-blend-overlay"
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

  if (variant === 1) {
    return (
      <div className="absolute inset-0 flex flex-col justify-between py-[9cqw] pl-[14cqw] pr-[9cqw]">
        <p className="text-[6cqw] font-medium uppercase tracking-[0.14em] opacity-80 line-clamp-1">{author}</p>
        <div>
          <div className="mb-[4cqw] h-px w-[26cqw]" style={{ background: foil }} />
          <p className={cn("font-display leading-[1.02]", long ? "text-[11cqw] line-clamp-5" : "text-[14cqw] line-clamp-4")}>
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
          <p className={cn("font-display leading-[1.05]", long ? "text-[9.5cqw] line-clamp-5" : "text-[11.5cqw] line-clamp-4")}>
            {title}
          </p>
          <div className="mx-auto my-[4cqw] h-px w-[18cqw] bg-[#1d2420]/40" />
          <p className="text-[5.5cqw] uppercase tracking-[0.12em] line-clamp-2">{author}</p>
        </div>
        {genre && <p className="mt-auto font-display text-[6cqw] italic opacity-80 line-clamp-1">{genre}</p>}
      </div>
    );
  }

  return (
    <div className="absolute inset-[6cqw] left-[11cqw] flex flex-col items-center border px-[6cqw] py-[9cqw] text-center" style={{ borderColor: `${foil}aa` }}>
      <p className={cn("font-display leading-[1.06]", long ? "text-[10cqw] line-clamp-6" : "text-[12.5cqw] line-clamp-5")}>{title}</p>
      <svg viewBox="0 0 40 8" className="my-[5cqw] w-[22cqw]" aria-hidden="true">
        <path d="M0 4h15M25 4h15" stroke={foil} strokeWidth="1" />
        <circle cx="20" cy="4" r="2" fill={foil} />
      </svg>
      <p className="text-[6cqw] tracking-[0.06em] opacity-90 line-clamp-2">{author}</p>
      {genre && (
        <p className="mt-auto font-display text-[5.5cqw] italic line-clamp-1" style={{ color: foil }}>
          {genre}
        </p>
      )}
    </div>
  );
}

/** A single book spine, used on the landing shelf and in empty states. */
export function BookSpine({
  title,
  author,
  seed,
  height,
  width,
  className,
}: {
  title: string;
  author?: string;
  seed?: string;
  height: number;
  width: number;
  className?: string;
}) {
  const b = bindingFor(seed ?? title);
  return (
    <div
      className={cn("relative flex shrink-0 flex-col items-center justify-between overflow-hidden rounded-[2px] py-3", className)}
      style={{
        height,
        width,
        backgroundColor: b.cloth,
        color: b.ink,
        boxShadow: "inset 2px 0 0 rgba(255,255,255,.12), inset -3px 0 0 rgba(0,0,0,.18), 0 6px 14px -8px rgba(0,0,0,.5)",
      }}
      aria-hidden="true"
    >
      <span className="block h-px w-3/5" style={{ background: b.foil }} />
      <span
        className="font-display text-[15px] leading-none [writing-mode:vertical-rl] rotate-180 whitespace-nowrap overflow-hidden text-ellipsis max-h-[75%]"
        title={title}
      >
        {title}
      </span>
      {author ? (
        <span className="text-[9px] uppercase tracking-[0.14em] opacity-75 [writing-mode:vertical-rl] rotate-180 whitespace-nowrap">
          {author.split(" ").slice(-1)[0]}
        </span>
      ) : (
        <span className="block h-px w-3/5" style={{ background: b.foil }} />
      )}
    </div>
  );
}
