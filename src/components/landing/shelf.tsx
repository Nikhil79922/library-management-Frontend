import { BookSpine } from "@/components/book/book-cover";

/** Public-domain titles, used only as decoration on the landing page. */
const SPINES = [
  { title: "Middlemarch", author: "George Eliot", h: 248, w: 46 },
  { title: "Moby-Dick", author: "Herman Melville", h: 270, w: 52 },
  { title: "The Odyssey", author: "Homer", h: 226, w: 40 },
  { title: "Persuasion", author: "Jane Austen", h: 236, w: 36 },
  { title: "Bleak House", author: "Charles Dickens", h: 262, w: 58 },
  { title: "Walden", author: "Henry David Thoreau", h: 214, w: 34 },
  { title: "Dubliners", author: "James Joyce", h: 242, w: 38 },
  { title: "Frankenstein", author: "Mary Shelley", h: 254, w: 44 },
  { title: "Leaves of Grass", author: "Walt Whitman", h: 230, w: 42 },
  { title: "The Republic", author: "Plato", h: 266, w: 48 },
  { title: "Jane Eyre", author: "Charlotte Brontë", h: 246, w: 44 },
  { title: "Don Quixote", author: "Miguel de Cervantes", h: 274, w: 60 },
];

const LEANING = 5;

/**
 * The landing page's one orchestrated moment: the plank slides out and the books drop onto it in turn.
 * The animation is CSS (`.shelf-book`, `.shelf-plank` in globals.css), so it plays from the first paint
 * without waiting for hydration, runs off the main thread, and ships no animation JavaScript.
 */
export function Shelf() {
  return (
    <div className="relative select-none" aria-hidden="true">
      <div className="flex items-end gap-[3px] overflow-hidden pl-1 pr-6">
        {SPINES.map((s, i) => (
          <div
            key={s.title}
            className="shelf-book"
            data-lean={i === LEANING ? "" : undefined}
            style={{ "--shelf-i": i, marginRight: i === LEANING ? 14 : undefined } as React.CSSProperties}
          >
            <BookSpine title={s.title} author={s.author} height={s.h} width={s.w} />
          </div>
        ))}
      </div>
      {/* The shelf plank */}
      <div className="shelf-plank h-3 rounded-[2px] bg-ink-soft shadow-[0_10px_24px_-10px_rgba(0,0,0,.6)] dark:bg-rule-strong" />
    </div>
  );
}
