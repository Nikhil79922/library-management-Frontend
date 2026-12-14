"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, FileUp, Upload } from "lucide-react";
import { BULK_LIMIT, booksApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import type { BookResponse, CreateBookRequest } from "@/lib/api/types";
import { bookSchema } from "@/lib/validation";
import { parseCsv, toCsv } from "@/lib/csv";
import { queryKeys, useGenreOptions } from "@/lib/hooks";
import { cn, formatPrice, plural } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { FormError, Textarea } from "@/components/ui/field";
import { Table, TwoLine, type Column } from "@/components/ui/data-table";
import { Badge, PageHeader, Panel, PanelHeader } from "@/components/ui/misc";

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
      <>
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
        <Panel className="overflow-hidden">
          <PanelHeader title="Imported books" description={plural(created.length, "book")} />
          <Table rows={created} columns={createdColumns} caption="Imported books" minWidth="min-w-[760px]" />
        </Panel>
      </>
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

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_17rem] xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0 space-y-5">
          <Panel>
            <PanelHeader title="Source" description="Upload a file, or paste CSV or JSON rows." />
            <div className="space-y-4 p-4 sm:p-5">
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files[0];
                  if (f) void readFile(f);
                }}
                className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-rule-strong bg-sunk/50 px-4 py-7 text-center transition-colors hover:border-accent/50 sm:flex-row sm:justify-between sm:px-5 sm:py-5 sm:text-left"
              >
                <div className="flex min-w-0 flex-col items-center gap-3 sm:flex-row">
                  <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-md border border-rule bg-surface text-accent shadow-card">
                    <FileUp className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink wrap-anywhere">{fileName ?? "Drop a .csv or .json file here"}</p>
                    <p className="text-[0.8125rem] text-muted">or paste rows below</p>
                  </div>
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
                <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
                  <Upload className="size-4" /> Choose file
                </Button>
              </div>

              <div>
                <label htmlFor="bulk-text" className="mb-1.5 block text-[0.8125rem] font-medium text-ink-soft">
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
                  className="font-mono text-base pointer-fine:text-[0.8125rem]"
                />
              </div>
            </div>
          </Panel>

          <FormError message={parsed.error ?? serverError} />

          {parsed.rows.length > 0 && (
            <Panel className="overflow-hidden">
              <PanelHeader
                title="Check your rows"
                description="Nothing is saved until every row is ready."
                actions={
                  <>
                    <Badge tone="ok">{validRows.length} ready</Badge>
                    {invalidCount > 0 && <Badge tone="danger">{invalidCount} need fixing</Badge>}
                    {tooMany && <Badge tone="warn">Limit is {BULK_LIMIT} per import</Badge>}
                  </>
                }
              />
              <Table
                rows={parsed.rows.map((r) => ({ ...r, id: r.index }))}
                columns={previewColumns}
                caption="Preview of the import"
                minWidth="min-w-[760px]"
              />
              <div className="flex flex-col gap-3 border-t border-rule px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <p className="text-[0.8125rem] text-muted">
                  {canSubmit
                    ? "All rows are ready. The books are added in one go."
                    : invalidCount > 0
                      ? "Fix the rows marked in red, then import."
                      : tooMany
                        ? `Split the file: at most ${BULK_LIMIT} rows per import.`
                        : " "}
                </p>
                <Button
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
            </Panel>
          )}
        </div>

        <Panel className="h-fit lg:sticky lg:top-[calc(var(--header)+1.5rem)]">
          <PanelHeader title="Columns" description="The first CSV row must be the header. JSON should be an array of objects with the same keys." />
          <dl className="divide-y divide-rule text-sm">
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
              <div key={k} className="px-4 py-2 sm:px-5">
                <dt className="font-mono text-[0.8125rem] text-ink wrap-anywhere">{k}</dt>
                <dd className="text-[0.8125rem] text-muted">{v}</dd>
              </div>
            ))}
          </dl>
          {genres.length > 0 && (
            <div className="border-t border-rule px-4 py-4 sm:px-5">
              <h3 className="text-[0.8125rem] font-medium text-ink-soft">Genre codes</h3>
              <p className="text-xs text-muted">Click a code to copy it.</p>
              <ul className="mt-2.5 flex flex-wrap gap-1.5 pointer-coarse:gap-2">
                {genres.slice(0, 30).map((g) => (
                  <li key={g.id}>
                    <button
                      type="button"
                      title={g.name}
                      onClick={() => navigator.clipboard?.writeText(g.code).then(() => toast.success(`Copied ${g.code}`))}
                      // Taller on touch, with a 2px ::after margin so the tap area reaches 44px without overlapping neighbours.
                      className={cn(
                        "relative rounded-md border border-rule bg-sunk/60 px-1.5 py-0.5 font-mono text-xs text-ink-soft transition-colors hover:border-accent hover:text-accent",
                        "pointer-coarse:min-h-10 pointer-coarse:px-2.5 pointer-coarse:text-sm pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-0.5",
                      )}
                    >
                      {g.code}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}

const previewColumns: Column<ParsedRow & { id: number }>[] = [
  { key: "row", header: "Row", className: "w-16", cell: (r) => <span className="text-muted tnum">{r.index}</span> },
  {
    key: "status",
    header: "Status",
    className: "w-32",
    cell: (r) => (r.errors.length === 0 ? <Badge tone="ok">Ready</Badge> : <Badge tone="danger">Needs fixing</Badge>),
  },
  { key: "book", header: "Book", cell: (r) => <TwoLine className="max-w-[18rem]" primary={r.title || "Untitled"} secondary={r.author || undefined} /> },
  { key: "isbn", header: "ISBN", cell: (r) => <span className="font-mono text-[0.8125rem] text-muted tnum">{r.isbn || "—"}</span> },
  {
    key: "problems",
    header: "Problems",
    cell: (r) =>
      r.errors.length === 0 ? (
        <span className="text-muted">—</span>
      ) : (
        <ul className="min-w-[14rem] space-y-0.5 text-[0.8125rem] text-danger wrap-break-word">
          {r.errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ),
  },
];

const createdColumns: Column<BookResponse>[] = [
  {
    key: "title",
    header: "Title",
    cell: (b) => (
      <TwoLine
        className="max-w-[22rem]"
        primary={
          <Link href={`/books/${b.id}`} className="underline-offset-2 transition-colors hover:text-accent hover:underline">
            {b.title}
          </Link>
        }
        secondary={b.author}
      />
    ),
  },
  { key: "isbn", header: "ISBN", cell: (b) => <span className="font-mono text-[0.8125rem] text-muted tnum">{b.isbn}</span> },
  { key: "genre", header: "Genre", cell: (b) => b.genreName },
  {
    key: "copies",
    header: "Copies",
    align: "right",
    cell: (b) => (
      <span>
        {b.availableCopies}
        <span className="text-muted"> / {b.totalCopies}</span>
      </span>
    ),
  },
  { key: "price", header: "Price", align: "right", cell: (b) => formatPrice(b.price) },
];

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
