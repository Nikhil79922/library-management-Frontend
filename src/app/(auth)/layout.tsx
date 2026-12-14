import { Logo, ThemeToggle } from "@/components/brand";
import { SpineWall } from "@/components/landing/spine-wall";
import { Lamp } from "@/components/motion/lamp";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] bg-surface lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="flex min-w-0 flex-col px-5 py-5 sm:px-10 sm:py-7">
        <div className="flex items-center justify-between gap-3">
          <Logo />
          <ThemeToggle className="-mr-2" />
        </div>
        <main className="flex flex-1 items-center justify-center py-10 sm:py-14">
          <div className="w-full min-w-0 max-w-[25rem]">{children}</div>
        </main>
        <p className="hidden text-[0.8125rem] text-muted sm:block">Donrifa library</p>
      </div>

      <aside className="sticky top-0 hidden h-dvh p-3 lg:block" aria-hidden="true">
        <Lamp className="h-full rounded-xl" rest={[0.5, 0.4]}>
          <SpineWall rows={5} />
          <div className="absolute inset-x-0 bottom-0 z-[1] h-1/2 bg-linear-to-t from-paper via-paper/80 to-transparent" />
          <div className="absolute inset-x-10 bottom-10 z-10 xl:inset-x-12 xl:bottom-12">
            <p className="text-3xl font-semibold leading-tight tracking-tight text-ink xl:text-4xl">
              Every shelf,
              <br />
              one membership.
            </p>
            <p className="mt-3 max-w-[44ch] text-[0.9375rem] leading-6 text-ink-soft">
              Join a plan, borrow from the whole catalogue, and keep your loans, renewals and fines in one place.
            </p>
          </div>
        </Lamp>
      </aside>
    </div>
  );
}
