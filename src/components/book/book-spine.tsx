import { bindingFor } from "@/lib/cover";
import { cn } from "@/lib/utils";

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
