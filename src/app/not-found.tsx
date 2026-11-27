import { Logo } from "@/components/brand";
import { ButtonLink } from "@/components/ui/button";
import { BookSpine } from "@/components/book/book-cover";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col px-5 py-5 sm:px-10">
      <Logo className="self-start" />
      <main className="flex flex-1 flex-col items-center justify-center py-10 text-center">
        <div className="mb-8 flex items-end gap-1" aria-hidden="true">
          <BookSpine title="Misfiled" height={150} width={36} seed="nf-1" />
          <BookSpine title="Not here" height={170} width={44} seed="nf-2" className="rotate-[9deg] origin-bottom-left ml-3" />
        </div>
        <h1 className="max-w-[18ch] font-display text-3xl leading-[1.1] text-balance text-ink sm:text-4xl">
          This page isn&rsquo;t on the shelf
        </h1>
        <p className="mt-3 max-w-md text-muted">The link may be mistyped, or the page has moved.</p>
        <ButtonLink href="/" className="mt-8">
          Go to the front desk
        </ButtonLink>
      </main>
    </div>
  );
}
