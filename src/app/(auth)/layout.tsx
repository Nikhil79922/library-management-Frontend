import { Logo, ThemeToggle } from "@/components/brand";
import { SpineWall } from "@/components/landing/spine-wall";
import { Lamp } from "@/components/motion/lamp";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex min-w-0 flex-col px-5 py-5 sm:px-10 sm:py-7">
        <div className="flex items-center justify-between gap-3">
          <Logo />
          <ThemeToggle className="-mr-2" />
        </div>
        <main className="flex flex-1 items-center justify-center py-10 sm:py-14">
          <div className="w-full min-w-0 max-w-[27rem]">{children}</div>
        </main>
      </div>

      <aside className="sticky top-0 hidden h-dvh lg:block" aria-hidden="true">
        <Lamp className="h-full" rest={[0.5, 0.4]}>
          <SpineWall rows={5} perRow={24} />
          <p className="absolute inset-x-12 bottom-12 z-10 font-display text-5xl leading-[1.05] text-[#f2ede1] xl:text-6xl">
            Every shelf,
            <br />
            <em>one membership.</em>
          </p>
        </Lamp>
      </aside>
    </div>
  );
}
