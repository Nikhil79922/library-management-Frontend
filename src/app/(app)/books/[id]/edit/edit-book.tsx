"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft } from "lucide-react";
import { booksApi } from "@/lib/api/endpoints";
import { errorMessage } from "@/lib/api/client";
import { queryKeys } from "@/lib/hooks";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { BookForm } from "@/components/book/book-form";
import { cn } from "@/lib/utils";
import { BookDetailSkeleton, backLink, useBookId } from "../book-detail";

export function EditBook() {
  const id = useBookId();
  const book = useQuery({ queryKey: queryKeys.book(id ?? 0), queryFn: () => booksApi.byId(id!), enabled: id !== null });

  if (id === null || book.isError) {
    return (
      <EmptyState
        className="mt-10"
        title="Couldn't open this book"
        description={book.error ? errorMessage(book.error) : "The link is wrong."}
        action={<ButtonLink href="/books">Back to the catalogue</ButtonLink>}
      />
    );
  }
  if (book.isPending) return <BookDetailSkeleton />;

  return (
    <>
      <PageHeader title="Edit book" description="Fields are required unless marked optional.">
        <Link href={`/books/${id}`} className={cn(backLink, "mb-3 pointer-coarse:mb-0")}>
          <ChevronLeft className="size-4 shrink-0" /> <span className="truncate">{book.data.title}</span>
        </Link>
      </PageHeader>
      <BookForm key={book.data.updatedAt} book={book.data} />
    </>
  );
}
