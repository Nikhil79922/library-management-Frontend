import { ReadingRoom } from "@/components/landing/reading-room";
import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <ReadingRoom>
      <p className="text-sm font-medium text-ink-soft tnum">Error 404</p>
      <h1 className="mt-3 max-w-[16ch] font-heading text-[clamp(2.5rem,9vw,5.5rem)] font-medium leading-[1.04] tracking-[-0.025em] text-balance text-ink">
        This page isn&rsquo;t on the shelf
      </h1>
      <p className="mt-5 max-w-[44ch] text-[1.0625rem] leading-7 text-ink-soft sm:text-lg sm:leading-8">
        The link may be mistyped, or the page has moved. Check the address, or start again from the home page.
      </p>
      <ButtonLink href="/" size="lg" className="mt-8 w-fit sm:h-12 sm:px-7 sm:text-base">
        Go to the home page
      </ButtonLink>
    </ReadingRoom>
  );
}
