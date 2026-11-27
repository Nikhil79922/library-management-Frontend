import { Logo, ThemeToggle } from "@/components/brand";
import { BookCover } from "@/components/book/book-cover";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
      <div className="flex min-w-0 flex-col px-5 py-5 sm:px-10">
        <div className="flex items-center justify-between gap-3">
          <Logo />
          <ThemeToggle className="-mr-2" />
        </div>
        <main className="flex flex-1 items-center justify-center py-8 sm:py-10">
          <div className="w-full min-w-0 max-w-[25rem]">{children}</div>
        </main>
      </div>

      <aside
        className="relative hidden overflow-hidden border-l border-rule bg-green-soft lg:flex lg:items-center lg:justify-center"
        aria-hidden="true"
      >
        <div className="relative size-105 2xl:size-125">
          <div className="absolute left-[18%] top-[10%] w-[44%] rotate-[-8deg]">
            <BookCover title="A Catalogue of Quiet Rooms" author="E. M. Hartwell" genre="Essays" seed="auth-1" />
          </div>
          <div className="absolute left-[40%] top-[20%] w-[46%] rotate-[5deg]">
            <BookCover title="The Lending Year" author="Ines Varga" genre="Fiction" seed="auth-3" />
          </div>
        </div>
        <p className="absolute bottom-10 left-10 right-10 font-display text-xl italic leading-snug text-green">
          Every book where it belongs.
        </p>
      </aside>
    </div>
  );
}
