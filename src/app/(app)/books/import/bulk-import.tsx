"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { CircleAlert, CircleCheck, Download, FileUp, Upload } from "lucide-react";
import { BULK_LIMIT, booksApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import type { BookResponse, CreateBookRequest } from "@/lib/api/types";
import { bookSchema } from "@/lib/validation";
import { parseCsv, toCsv } from "@/lib/csv";
import { queryKeys, useGenreOptions } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { FormError, Textarea } from "@/components/ui/field";
import { Badge, PageHeader, Panel } from "@/components/ui/misc";
import { BookCover } from "@/components/book/book-cover";

const COLUMNS = [
  "isbn", "title", "author", "genre", "publisher", "publishedDate", "language",
  "pages", "description", "totalCopies", "availableCopies", "price", "coverImageUrl",
] as const;

const TEMPLATE = [
  [...COLUMNS],
  [
    "9780141439518", "Pride and Prejudice", "Jane Austen", "FICTION", "Penguin Classics", "2002-12-31", "English",
    "480", "A witty study of manners, marriage and money in Regency England.", "4", "4", "9.99", "",
  ],
];

interface ParsedRow {
  index: number;
  payload?: CreateBookRequest;
  errors: string[];
  title: string;
  author: string;
  isbn: string;
}

export function BulkImport() {
  const queryClient = useQueryClient();
  const { options: genres } = useGenreOptions("all");
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [created, setCreated] = useState<BookResponse[] | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const parsed = useMemo(() => parseInput(text, genres), [text, genres]);
  const validRows = parsed.rows.filter((r) => r.payload && r.errors.length === 0);
  const invalidCount = parsed.rows.length - validRows.length;
  const tooMany = parsed.rows.length > BULK_LIMIT;
  const canSubmit = parsed.rows.length > 0 && invalidCount === 0 && !tooMany && !parsed.error;

  const submit = useMutation({
    mutationFn: () => booksApi.createBulk(validRows.map((r) => r.payload!)),
    onSuccess: (books) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.books });
      void queryClient.invalidateQueries({ queryKey: queryKeys.stats });
      setCreated(books);
      setText("");
      setFileName(null);
      toast.success(`Imported ${books.length} book${books.length === 1 ? "" : "s"}`);
    },
    onError: (err) => setServerError(errorMessage(err)),
  });

  const downloadTemplate = () => {
    const blob = new Blob([toCsv(TEMPLATE)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "donrifa-books-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const readFile = async (file: File) => {
    if (file.size > 1_000_000) return toast.error("That file is too large. Keep it under 1 MB.");
    setFileName(file.name);
    setCreated(null);
    setServerError(null);
    setText(await file.text());
  };

  if (created) {
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <PageHeader
          title={`${created.length} book${created.length === 1 ? "" : "s"} added`}
          description="They're in the catalogue now."
          actions={
            <>
              <ButtonLink href="/books?sort=createdAt,desc" variant="secondary">
                View in catalogue
              </ButtonLink>
              <Button onClick={() => setCreated(null)}>Import more</Button>
            </>
          }
        />
        <div className="@container">
          <div className="grid grid-cols-3 gap-4 @lg:grid-cols-4 @lg:gap-5 @2xl:grid-cols-6 @4xl:grid-cols-8">
            {created.map((b, i) => (
              <motion.div key={b.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
                <Link href={`/books/${b.id}`} className="group block">
                  <BookCover title={b.title} author={b.author} genre={b.genreName} seed={`${b.title}|${b.isbn}`} coverImageUrl={b.coverImageUrl} interactive />
                </Link>
              </motion.div>
            ))}
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <>
      <PageHeader
        title="Import books"
        description={`Add up to ${BULK_LIMIT} books at once from a CSV file or JSON. Every row is checked before anything is saved, and the import is all-or-nothing.`}
        actions={
          <Button variant="secondary" onClick={downloadTemplate}>
            <Download className="size-4" /> CSV template
          </Button>
        }
      />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_16rem] xl:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0 space-y-5">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files[0];
              if (f) void readFile(f);
            }}
            className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-rule-strong bg-surface/60 px-4 py-8 text-center transition-colors hover:border-accent/50 sm:px-6 sm:py-10"
          >
            <FileUp className="size-7 text-accent" strokeWidth={1.5} aria-hidden="true" />
            <div>
              <p className="font-medium text-ink wrap-anywhere">{fileName ?? "Drop a .csv or .json file here"}</p>
              <p className="mt-1 text-sm text-muted">or paste rows below</p>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.json,text/csv,application/json"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void readFile(f);
                e.target.value = "";
              }}
            />
            <Button variant="secondary" size="sm" className="pointer-coarse:h-11 pointer-coarse:px-4" onClick={() => fileRef.current?.click()}>
              <Upload className="size-4" /> Choose file
            </Button>
          </div>

          <div>
            <label htmlFor="bulk-text" className="mb-1.5 block text-sm font-medium text-ink-soft">
              Rows
            </label>
            <Textarea
              id="bulk-text"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setFileName(null);
                setServerError(null);
              }}
              rows={8}
              spellCheck={false}
              placeholder={`${COLUMNS.join(",")}\n…`}
              className="font-[ui-monospace,SFMono-Regular,Menlo,monospace] text-base pointer-fine:text-[0.8125rem]"
            />
          </div>

          <FormError message={parsed.error ?? serverError} />

          <AnimatePresence>
            {parsed.rows.length > 0 && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <h2 className="mr-2 font-display text-xl text-ink">Check your rows</h2>
                  <Badge tone="accent">{validRows.length} ready</Badge>
                  {invalidCount > 0 && <Badge tone="danger">{invalidCount} need fixing</Badge>}
                  {tooMany && <Badge tone="warn">Limit is {BULK_LIMIT} per import</Badge>}
                </div>
                <div className="overflow-hidden rounded-lg border border-rule bg-surface">
                  <ul className="divide-y divide-rule">
                    {parsed.rows.map((r) => (
                      <li key={r.index} className="flex gap-3 px-3 py-3 sm:px-4">
                        {r.errors.length === 0 ? (
                          <CircleCheck className="mt-0.5 size-4 shrink-0 text-accent" aria-label="Ready" />
                        ) : (
                          <CircleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-label="Needs fixing" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-ink wrap-break-word">
                            <span className="mr-2 text-muted tnum">Row {r.index}</span>
                            <span className="font-medium">{r.title || "Untitled"}</span>
                            {r.author && <span className="text-muted"> by {r.author}</span>}
                          </p>
                          {r.errors.length > 0 && (
                            <ul className="mt-1 space-y-0.5 text-xs text-danger wrap-break-word">
                              {r.errors.map((e) => (
                                <li key={e}>{e}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                        <span className="hidden shrink-0 text-xs text-muted tnum sm:block">{r.isbn}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-5 flex justify-end">
                  <Button
                    size="lg"
                    className="w-full sm:w-auto"
                    disabled={!canSubmit}
                    loading={submit.isPending}
                    onClick={() => {
                      setServerError(null);
                      submit.mutate();
                    }}
                  >
                    Import {validRows.length} book{validRows.length === 1 ? "" : "s"}
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <Panel className="h-fit p-5 text-sm">
          <h2 className="font-display text-lg text-ink">Columns</h2>
          <p className="mt-1 text-muted">The first CSV row must be the header. JSON should be an array of objects with the same keys.</p>
          <dl className="mt-4 space-y-2.5">
            {[
              ["isbn", "10 or 13 digits"],
              ["title, author", "Required"],
              ["genre", "Genre code or ID"],
              ["publishedDate", "YYYY-MM-DD"],
              ["language, description", "Required"],
              ["pages, totalCopies, availableCopies", "Whole numbers"],
              ["price", "e.g. 12.50"],
              ["publisher, coverImageUrl", "Optional"],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="font-medium text-ink-soft">{k}</dt>
                <dd className="text-muted">{v}</dd>
              </div>
            ))}
          </dl>
          {genres.length > 0 && (
            <>
              <h3 className="mt-6 font-medium text-ink-soft">Genre codes</h3>
              <ul className="mt-2 flex flex-wrap gap-1.5 pointer-coarse:gap-2">
                {genres.slice(0, 30).map((g) => (
                  <li key={g.id}>
                    <button
                      type="button"
                      title={g.name}
                      onClick={() => navigator.clipboard?.writeText(g.code).then(() => toast.success(`Copied ${g.code}`))}
                      // Taller on touch, with a 2px ::after margin so the tap area reaches 44px without overlapping neighbours.
                      className={cn(
                        "relative rounded border border-rule px-1.5 py-0.5 text-xs text-ink-soft tnum hover:border-accent hover:text-accent",
                        "pointer-coarse:min-h-10 pointer-coarse:px-2.5 pointer-coarse:text-sm pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-0.5",
                      )}
                    >
                      {g.code}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>
      </div>
    </>
  );
}

/* ---------------- Parsing and validation ---------------- */

type RawRecord = Record<string, unknown>;

function parseInput(text: string, genres: Array<{ id: number; code: string }>): { rows: ParsedRow[]; error?: string } {
  const trimmed = text.trim();
  if (!trimmed) return { rows: [] };

  let records: RawRecord[];
  try {
    if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
      const json = JSON.parse(trimmed);
      records = Array.isArray(json) ? json : [json];
    } else {
      const table = parseCsv(trimmed);
      const header = (table[0] ?? []).map((h) => h.trim());
      const missing = ["isbn", "title", "author"].filter((c) => !header.includes(c));
      if (missing.length) return { rows: [], error: `The header row is missing: ${missing.join(", ")}. Download the template to see the format.` };
      records = table.slice(1).map((cells) => Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ""])));
    }
  } catch {
    return { rows: [], error: "This isn't valid CSV or JSON. Check for unclosed quotes or brackets." };
  }

  const seen = new Map<string, number>();
  const rows = records.map((rec, i): ParsedRow => {
    const str = (k: string) => (rec[k] === undefined || rec[k] === null ? "" : String(rec[k]).trim());
    const numOrNaN = (k: string) => (str(k) === "" ? Number.NaN : Number(str(k)));
    const errors: string[] = [];

    const genreRaw = str("genre") || str("genreId") || str("genreCode");
    const genre = genres.find((g) => String(g.id) === genreRaw || g.code === genreRaw.toUpperCase());
    if (!genreRaw) errors.push("Genre is required");
    else if (!genre) errors.push(`Unknown genre "${genreRaw}"`);

    const candidate = {
      isbn: str("isbn").replace(/[\s-]/g, "").toUpperCase(),
      title: str("title"),
      author: str("author"),
      genreId: genre?.id ?? 1,
      publisher: str("publisher"),
      publishedDate: str("publishedDate"),
      language: str("language"),
      pages: numOrNaN("pages"),
      description: str("description"),
      totalCopies: numOrNaN("totalCopies"),
      availableCopies: numOrNaN("availableCopies"),
      price: numOrNaN("price"),
      coverImageUrl: str("coverImageUrl"),
    };

    const result = bookSchema.safeParse(candidate);
    if (!result.success) {
      for (const issue of result.error.issues) {
        if (issue.path[0] === "genreId") continue;
        errors.push(issue.message);
      }
    }

    if (candidate.isbn) {
      const prev = seen.get(candidate.isbn);
      if (prev !== undefined) errors.push(`Same ISBN as row ${prev}`);
      else seen.set(candidate.isbn, i + 1);
    }

    const payload: CreateBookRequest | undefined =
      result.success && genre
        ? {
            ...result.data,
            genreId: genre.id,
            publisher: result.data.publisher || undefined,
            coverImageUrl: result.data.coverImageUrl || undefined,
          }
        : undefined;
    if (payload) delete (payload as { active?: boolean }).active;

    return { index: i + 1, payload, errors: [...new Set(errors)], title: candidate.title, author: candidate.author, isbn: candidate.isbn };
  });

  return { rows };
}
