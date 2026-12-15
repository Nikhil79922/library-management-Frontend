"use client";

import { useLayoutEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo, ThemeToggle } from "@/components/brand";
import { BrandBand, BrandPanel, PhoneTop } from "./brand-panel";

const CONSOLE_HINT = "Folio-console";

/**
 * Members' sign-in pages wear the reading room; the staff door wears whatever its visitor last used. The
 * boot script in the root layout sets the console palette (html.calm) on a fresh load of /admin/login for
 * returning staff and never on members' pages. Client navigation between the two doors doesn't run that
 * script again, so this does the same before paint.
 */
function useDoorPalette(staff: boolean) {
  useLayoutEffect(() => {
    const classes = document.documentElement.classList;
    if (!staff) {
      classes.remove("calm");
      return;
    }
    try {
      if (localStorage.getItem(CONSOLE_HINT) === "1") classes.add("calm");
    } catch {
      /* storage blocked */
    }
  }, [staff]);
}

export function AuthShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const staff = pathname === "/admin" || pathname.startsWith("/admin/");
  useDoorPalette(staff);

  if (staff) {
    // The staff door: plain, in the page's own tokens, so it looks right in either palette.
    return (
      <div className="flex min-h-dvh flex-col bg-surface px-5 py-4 sm:bg-paper sm:px-10 sm:py-7">
        <header className="flex items-center justify-between gap-3">
          <Logo />
          <ThemeToggle className="-mr-2" />
        </header>
        <main className="flex flex-1 items-start justify-center pb-10 pt-8 sm:items-center sm:py-14">
          <div className="w-full min-w-0 max-w-[25rem] sm:max-w-[28rem] sm:rounded-xl sm:border sm:border-rule sm:bg-surface sm:p-9 sm:shadow-card">
            {children}
          </div>
        </main>
      </div>
    );
  }

  const scene = pathname === "/register" || pathname.startsWith("/register/") ? "join" : "return";

  return (
    <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] bg-surface lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <div className="flex min-w-0 flex-col px-5 pb-4 pt-2 sm:px-10 md:py-7">
        <PhoneTop scene={scene} />
        <header className="hidden items-center justify-between gap-3 md:flex">
          <Logo />
          <ThemeToggle className="-mr-2" />
        </header>
        <BrandBand scene={scene} />
        {/* Phones start the form right under the band; larger screens centre it in the column. */}
        <main className="flex flex-1 items-start justify-center pb-10 pt-7 md:items-center md:py-14">
          <div className="w-full min-w-0 max-w-[25rem] xl:max-w-[26.5rem]">{children}</div>
        </main>
        <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[0.8125rem] text-muted">
          <span>Folio library</span>
          <Link href="/admin/login" className="tap underline-offset-4 hover:text-ink hover:underline">
            Staff sign-in
          </Link>
        </footer>
      </div>
      <BrandPanel scene={scene} />
    </div>
  );
}
