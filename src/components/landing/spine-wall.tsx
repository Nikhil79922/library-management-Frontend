import { BookSpine } from "@/components/book/book-spine";
import { hashString } from "@/lib/cover";
import { cn } from "@/lib/utils";

/** Public-domain titles, used only as scenery. */
const TITLES: Array<[string, string]> = [
  ["Middlemarch", "Eliot"], ["Moby-Dick", "Melville"], ["The Odyssey", "Homer"], ["Persuasion", "Austen"],
  ["Bleak House", "Dickens"], ["Walden", "Thoreau"], ["Dubliners", "Joyce"], ["Frankenstein", "Shelley"],
  ["Leaves of Grass", "Whitman"], ["The Republic", "Plato"], ["Jane Eyre", "Brontë"], ["Don Quixote", "Cervantes"],
  ["Gitanjali", "Tagore"], ["The Iliad", "Homer"], ["Candide", "Voltaire"], ["Germinal", "Zola"],
  ["Emma", "Austen"], ["The Trial", "Kafka"], ["Faust", "Goethe"], ["Meditations", "Aurelius"],
  ["Ulysses", "Joyce"], ["Villette", "Brontë"], ["Dracula", "Stoker"], ["The Idiot", "Dostoevsky"],
  ["Anna Karenina", "Tolstoy"], ["Shakuntala", "Kalidasa"], ["Vanity Fair", "Thackeray"], ["Cranford", "Gaskell"],
  ["Utopia", "More"], ["The Aeneid", "Virgil"], ["Sonnets", "Shakespeare"], ["Tom Jones", "Fielding"],
];

function Row({ row, perRow }: { row: number; perRow: number }) {
  return (
    <div className="flex shrink-0 items-end gap-[3px] pr-[3px]">
      {Array.from({ length: perRow }, (_, i) => {
        const [title, author] = TITLES[(i * 7 + row * 11) % TITLES.length];
        const h = hashString(`${row}:${i}:${title}`);
        return (
          <BookSpine
            key={i}
            title={title}
            author={author}
            seed={`${title}${h % 5}`}
            height={176 + (h % 58)}
            width={34 + ((h >> 6) % 26)}
          />
        );
      })}
    </div>
  );
}

/** Shelves that drift slowly past each other. Server-rendered, so it costs no hydration. */
export function SpineWall({ rows = 4, perRow = 34, className }: { rows?: number; perRow?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 flex select-none flex-col justify-center", className)}>
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="border-b-[10px] border-[#1c1712] pt-3 shadow-[0_14px_18px_-8px_rgba(0,0,0,.9)]">
          <div
            className="flex w-max animate-ticker items-end"
            style={{ animationDuration: `${190 + row * 45}s`, animationDirection: row % 2 ? "reverse" : "normal" }}
          >
            <Row row={row} perRow={perRow} />
            <Row row={row} perRow={perRow} />
          </div>
        </div>
      ))}
    </div>
  );
}
