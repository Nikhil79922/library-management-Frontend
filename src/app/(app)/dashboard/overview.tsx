"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { BookPlus, FileUp, FolderPlus, ScanBarcode } from "lucide-react";
import { booksApi, genresApi } from "@/lib/api/endpoints";
import { ApiError, errorMessage } from "@/lib/api/client";
import { queryKeys } from "@/lib/hooks";
import { useSession } from "@/lib/auth/use-session";
import { cn, formatNumber, greeting } from "@/lib/utils";
import { Button, ButtonLink } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { EmptyState, Panel } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/spinner";
import { BookCard, BookGrid, BookGridSkeleton } from "@/components/book/book-bits";

/** Small "See all" style links; on touch screens padding (cancelled by negative margin) makes the tap area 44px tall. */
const sectionLink = "text-sm font-medium text-green underline-offset-4 hover:underline pointer-coarse:-my-3 pointer-coarse:py-3";

export function Overview() {
  const { user, canManage } = useSession();
  const firstName = user?.fullName.split(" ")[0] ?? "";

  return (
    <div className="space-y-10 sm:space-y-12">
      {/* Wraps instead of splitting at a breakpoint: the greeting keeps one line while there's room beside the actions. */}
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div className="min-w-0">
          <h1 className="font-display text-[2.375rem] leading-[1.08] text-ink wrap-break-word sm:text-5xl">
            {greeting()}, {firstName}.
          </h1>
          <p className="mt-2 text-muted">Here&rsquo;s the state of the catalogue today.</p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/books/new">
              <BookPlus className="size-4" /> Add a book
            </ButtonLink>
            <ButtonLink href="/books/import" variant="secondary">
              <FileUp className="size-4" /> Import
            </ButtonLink>
            <ButtonLink href="/genres?new=1" variant="secondary">
              <FolderPlus className="size-4" /> New genre
            </ButtonLink>
          </div>
        )}
      </header>

      <Stats />

      {/* Side column only from xl: next to the app sidebar at lg it would leave the covers about 60px wide. */}
      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <RecentlyAdded />
        <div className="grid gap-8 md:grid-cols-2 md:items-start xl:block xl:space-y-8">
          <IsbnLookup />
          <TopGenres />
        </div>
      </div>
    </div>
  );
}

const STAT_FIGURE = "block font-display text-[2.5rem] leading-none text-ink tnum sm:text-5xl";

function Stats() {
  const stats = useQuery({
    queryKey: queryKeys.stats,
    queryFn: async () => {
      const [titles, copies, genres] = await Promise.all([
        booksApi.countActive(),
        booksApi.countAvailable(),
        genresApi.countActive(),
      ]);
      return { titles, copies, genres };
    },
  });

  const items = [
    { label: "titles in the catalogue", value: stats.data?.titles, href: "/books" },
    { label: "copies on the shelves now", value: stats.data?.copies, href: "/books?sort=availableCopies,desc" },
    { label: "active genres", value: stats.data?.genres, href: "/genres" },
  ];

  if (stats.isError) {
    return <p className="text-sm text-danger">Couldn&rsquo;t load catalogue totals. {errorMessage(stats.error)}</p>;
  }

  return (
    <dl className="grid grid-cols-1 divide-y divide-rule border-y border-rule sm:grid-cols-3 sm:divide-x sm:divide-y-0">
      {/* Phones: one compact line per figure (number, then label). Wider: three columns, label under the number. */}
      {items.map((s) => (
        <Link
          key={s.label}
          href={s.href}
          className="group flex flex-row-reverse items-baseline justify-end gap-3 px-1 py-4 transition-colors sm:flex-col-reverse sm:items-start sm:justify-start sm:gap-0 sm:px-6 sm:py-6 sm:first:pl-0"
        >
          <dt className="min-w-0 text-sm text-muted sm:mt-2">{s.label}</dt>
          <dd className="relative">
            {s.value === undefined ? (
              <>
                {/* An invisible figure reserves the exact height and text baseline (the phone layout aligns
                    the label to it), so nothing shifts when the numbers arrive. The shimmer sits on top. */}
                <span className={cn(STAT_FIGURE, "invisible")}>000</span>
                <Skeleton className="absolute inset-0" />
              </>
            ) : (
              <span className={cn(STAT_FIGURE, "group-hover:text-green")}>{formatNumber(s.value)}</span>
            )}
          </dd>
        </Link>
      ))}
    </dl>
  );
}

/** Two-up on phones shows the newest four; "See all" covers the rest. */
const RECENT_ON_PHONES = "@max-md:[&>:nth-child(n+5)]:hidden";

function RecentlyAdded() {
  const { canManage } = useSession();
  const params = { page: 0, size: 8, sort: "createdAt,desc", active: true };
  const recent = useQuery({ queryKey: queryKeys.bookSearch(params), queryFn: () => booksApi.search(params) });

  return (
    <section aria-labelledby="recent-heading">
      <div className="mb-5 flex items-baseline justify-between">
        <h2 id="recent-heading" className="font-display text-2xl text-ink">
          Recently added
        </h2>
        <Link href="/books?sort=createdAt,desc" className={sectionLink}>
          See all
        </Link>
      </div>
      {recent.isPending ? (
        <BookGridSkeleton count={8} cols="strip" className={RECENT_ON_PHONES} />
      ) : recent.isError ? (
        <p className="text-sm text-danger">{errorMessage(recent.error)}</p>
      ) : recent.data.empty ? (
        <EmptyState
          title="The shelves are empty"
          description={canManage ? "Add your first book, or import up to 20 at once." : "No books have been added yet."}
          action={canManage ? <ButtonLink href="/books/new">Add a book</ButtonLink> : undefined}
        />
      ) : (
        <BookGrid cols="strip" className={RECENT_ON_PHONES}>
          {recent.data.content.map((b, i) => (
            <BookCard key={b.id} book={b} priority={i < 4} />
          ))}
        </BookGrid>
      )}
    </section>
  );
}

function IsbnLookup() {
  const router = useRouter();
  const [isbn, setIsbn] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const lookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = isbn.replace(/[\s-]/g, "").toUpperCase();
    if (!/^(?:[0-9]{9}[0-9X]|[0-9]{13})$/.test(clean)) return setError("Enter a 10- or 13-digit ISBN.");
    setError(null);
    setBusy(true);
    try {
      const book = await booksApi.byIsbn(clean);
      router.push(`/books/${book.id}`);
      setBusy(false);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 404 ? `No book has ISBN ${clean}.` : errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Panel className="p-5">
      <h2 className="flex items-center gap-2 font-display text-lg text-ink">
        <ScanBarcode className="size-4.5 text-green" aria-hidden="true" /> Look up by ISBN
      </h2>
      <form onSubmit={lookup} className="mt-3 flex gap-2" noValidate>
        <label htmlFor="isbn-lookup" className="sr-only">
          ISBN
        </label>
        <Input
          id="isbn-lookup"
          value={isbn}
          onChange={(e) => setIsbn(e.target.value)}
          placeholder="978…"
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          className="tnum"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "isbn-error" : undefined}
        />
        <Button type="submit" variant="secondary" loading={busy} className="shrink-0 pointer-coarse:h-11">
          Find
        </Button>
      </form>
      {error && (
        <p id="isbn-error" role="alert" className="mt-2 text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </Panel>
  );
}

function TopGenres() {
  const top = useQuery({
    queryKey: queryKeys.topGenres,
    queryFn: () => genresApi.topOrder({ page: 0, size: 8 }),
  });

  return (
    <section aria-labelledby="genres-heading">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 id="genres-heading" className="font-display text-lg text-ink">
          Browse by genre
        </h2>
        <Link href="/genres" className={sectionLink}>
          All genres
        </Link>
      </div>
      {top.isPending ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-9" />
          ))}
        </div>
      ) : top.isError ? (
        <p className="text-sm text-danger">{errorMessage(top.error)}</p>
      ) : top.data.empty ? (
        <p className="text-sm text-muted">No genres yet.</p>
      ) : (
        <ul className="divide-y divide-rule border-y border-rule">
          {top.data.content.map((g) => (
            <li key={g.id}>
              <Link
                href={`/books?genreId=${g.id}`}
                className="flex items-center justify-between gap-3 py-2.5 text-[0.9375rem] text-ink-soft transition-colors hover:text-green pointer-coarse:py-3"
              >
                <span className="truncate">{g.name}</span>
                {g.subGenres.length > 0 && (
                  <span className="shrink-0 text-xs text-muted tnum">
                    {g.subGenres.length} sub-genre{g.subGenres.length === 1 ? "" : "s"}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
