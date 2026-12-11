"use client";

import { Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { LogOut, UserRound, X } from "lucide-react";
import { Logo, Mark, ThemeToggle } from "@/components/brand";
import { useSession, useSignOut } from "@/lib/auth/use-session";
import { wasSignedOutOnPurpose } from "@/lib/auth/session";
import { cn, initials } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
}

const MEMBER_NAV: NavItem[] = [
  { href: "/dashboard", label: "Overview" },
  { href: "/books", label: "Catalogue" },
  { href: "/genres", label: "Genres" },
  { href: "/loans", label: "Loans" },
  { href: "/fines", label: "Fines" },
  { href: "/membership", label: "Membership" },
];

const ADMIN_NAV: NavItem[] = [
  { href: "/dashboard", label: "Overview" },
  { href: "/books", label: "Catalogue" },
  { href: "/genres", label: "Genres" },
  { href: "/desk/members", label: "Members" },
  { href: "/desk/loans", label: "Loans" },
  { href: "/desk/fines", label: "Fines" },
  { href: "/desk/plans", label: "Plans" },
  { href: "/desk/subscriptions", label: "Subscriptions" },
  { href: "/desk/payments", label: "Payments" },
];

const isActive = (pathname: string | null, href: string) => !!pathname && (pathname === href || pathname.startsWith(`${href}/`));

/** Brightens while a click waits on a route that wasn't prefetched; held back 100ms so quick ones never flash it. */
function PendingHint() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden="true"
      className={cn("absolute inset-x-0 bottom-0 h-px origin-left bg-accent transition-transform duration-700", pending ? "scale-x-100 delay-100" : "scale-x-0")}
    />
  );
}

function TopNavLinks({ items, pathname }: { items: NavItem[]; pathname: string | null }) {
  const list = useRef<HTMLUListElement>(null);
  const line = useRef<HTMLLIElement>(null);

  // One underline that slides to the current page. Placed by offset inside the bar, so scroll never moves it.
  useLayoutEffect(() => {
    const ul = list.current;
    const mark = line.current;
    if (!ul || !mark) return;
    const place = () => {
      const link = ul.querySelector<HTMLElement>("a[aria-current]");
      const first = mark.style.opacity !== "1";
      mark.style.transitionDuration = first ? "0s" : "";
      mark.style.opacity = link ? "1" : "0";
      if (link) mark.style.transform = `translateX(${link.offsetLeft + 8}px) scaleX(${(link.offsetWidth - 16) / 100})`;
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(ul);
    return () => ro.disconnect();
  }, [pathname, items]);

  return (
    <ul ref={list} className="relative flex items-stretch gap-6 2xl:gap-9">
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <li key={item.href} className="flex">
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              // Padding (given back as margin) so the whole height of the bar around a word is the link.
              className={cn("caps static -mx-2 flex items-center px-2 transition-colors duration-300", active ? "text-ink" : "text-muted hover:text-ink")}
            >
              <span className="relative flex h-full items-center">
                {item.label}
                {!active && <PendingHint />}
              </span>
            </Link>
          </li>
        );
      })}
      <li
        ref={line}
        role="presentation"
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 h-px w-[100px] origin-left bg-accent opacity-0 transition-transform duration-600 ease-expo"
      />
    </ul>
  );
}

/**
 * While pages change, the browser can't hit the header: anything named in a view transition is skipped
 * until it ends. A quick second click would be lost, so hand it to the header link under the pointer.
 */
function useHeaderClicksDuringTransitions() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!e.isTrusted || e.button !== 0 || document.body.hasAttribute("data-scroll-locked")) return;
      if (!CSS.supports("selector(:active-view-transition)") || !document.documentElement.matches(":active-view-transition")) return;
      const header = document.querySelector("header.sticky");
      if (!header || header.contains(e.target as Node)) return;
      const link = [...header.querySelectorAll("a")].find((a) => {
        const r = a.getBoundingClientRect();
        return r.width > 0 && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      });
      if (!link) return;
      e.preventDefault();
      e.stopPropagation();
      link.click();
    };
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, []);
}

/** usePathname suspends under dynamic routes with Cache Components, so it sits in its own Suspense leaf. */
function TopNav({ items, className }: { items: NavItem[]; className?: string }) {
  return (
    <nav aria-label="Main" className={cn("hidden self-stretch", className)}>
      <Suspense fallback={<TopNavLinks items={items} pathname={null} />}>
        <ActiveTopNav items={items} />
      </Suspense>
    </nav>
  );
}

function ActiveTopNav({ items }: { items: NavItem[] }) {
  return <TopNavLinks items={items} pathname={usePathname()} />;
}

const menuItem =
  "flex h-10 pointer-coarse:h-11 cursor-pointer items-center gap-2.5 px-3 text-sm text-ink-soft outline-none data-[highlighted]:bg-sunk data-[highlighted]:text-ink";

function UserMenu() {
  const { user } = useSession();
  const { signOut } = useSignOut();
  if (!user) return null;
  return (
    <Dropdown.Root modal={false}>
      <Dropdown.Trigger
        aria-label={`Account menu for ${user.fullName}`}
        className="flex size-10 items-center justify-center rounded-full border border-rule-strong font-display text-base text-ink transition-colors duration-300 hover:border-accent hover:text-accent data-[state=open]:border-accent pointer-coarse:size-11"
      >
        {initials(user.fullName) || "?"}
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content
          align="end"
          sideOffset={10}
          className="z-50 min-w-60 origin-(--radix-dropdown-menu-content-transform-origin) border border-rule-strong bg-surface p-1 shadow-pop data-[state=open]:animate-menu-in data-[state=closed]:animate-menu-out"
        >
          <div className="px-3 pb-2 pt-3">
            <p className="truncate font-display text-xl leading-tight text-ink">{user.fullName}</p>
            <p className="truncate text-sm text-muted">{user.email}</p>
          </div>
          <Dropdown.Separator className="my-1 h-px bg-rule" />
          <Dropdown.Item asChild>
            <Link href="/account" className={menuItem}>
              <UserRound className="size-4" /> Account
            </Link>
          </Dropdown.Item>
          <Dropdown.Item onSelect={() => void signOut()} className={menuItem}>
            <LogOut className="size-4" /> Sign out
          </Dropdown.Item>
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}

/** Small screens: the whole page becomes the menu. */
function FullMenu({ items, className }: { items: NavItem[]; className?: string }) {
  const [open, setOpen] = useState(false);
  const { user } = useSession();
  const { signOut } = useSignOut();
  const close = () => setOpen(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        aria-label="Open menu"
        className={cn("inline-flex size-11 flex-col items-center justify-center gap-[7px] rounded-full border border-rule-strong transition-[border-color,scale] duration-200 hover:border-accent active:scale-90", className)}
      >
        <span className="h-px w-4 bg-ink" />
        <span className="h-px w-4 bg-ink" />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Content
          data-lenis-prevent
          className="fixed inset-0 z-50 flex flex-col overflow-y-auto overscroll-contain bg-paper focus:outline-none data-[state=open]:animate-menu-page-in data-[state=closed]:pointer-events-none data-[state=closed]:animate-menu-page-out"
          // Stays above the page that changes behind it as it lifts away.
          style={{ viewTransitionName: "menu", viewTransitionClass: "above" } as React.CSSProperties}
        >
          <Dialog.Title className="sr-only">Menu</Dialog.Title>
          <Dialog.Description className="sr-only">Main navigation</Dialog.Description>
          <div className="flex h-(--header) shrink-0 items-center justify-between px-4 sm:px-8">
            <span onClick={close}>
              <Logo href="/dashboard" />
            </span>
            <Dialog.Close aria-label="Close menu" className="inline-flex size-11 items-center justify-center rounded-full border border-rule-strong text-ink transition-[border-color,scale] duration-200 hover:border-accent active:scale-90">
              <X className="size-4 animate-check-in [animation-delay:200ms] [animation-fill-mode:both]" />
            </Dialog.Close>
          </div>
          <nav aria-label="Menu" className="flex flex-1 flex-col justify-center px-4 py-8 short:py-2 sm:px-8">
            <ul className="short:grid short:grid-cols-2 short:gap-x-8">
              {items.map((item, i) => (
                <li key={item.href} className="border-b border-rule">
                  <Link href={item.href} onClick={close} className="block py-2.5 font-display text-[clamp(1.875rem,min(10vw,5.2dvh),2.75rem)] leading-none text-ink transition-colors hover:text-accent short:text-[1.625rem]">
                    <span className="line-mask" style={{ "--i": i * 0.5 + 1.5 } as React.CSSProperties}>
                      <span>{item.label}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-6 text-sm text-muted sm:px-8">
            <Link href="/account" onClick={close} className="inline-flex min-h-11 items-center hover:text-ink">
              {user?.fullName}
            </Link>
            <button type="button" onClick={() => void signOut()} className="inline-flex min-h-11 items-center hover:text-ink">
              Sign out
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Client-side guard: the access token lives in memory, so protection happens after the refresh-cookie exchange. */
function useRequireSession() {
  const { status } = useSession();
  const router = useRouter();
  useEffect(() => {
    if (status === "anonymous") {
      if (wasSignedOutOnPurpose()) {
        router.replace("/login");
        return;
      }
      const next = window.location.pathname + window.location.search;
      router.replace(`/login?next=${encodeURIComponent(next)}`);
    }
  }, [status, router]);
  return status;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const status = useRequireSession();
  const { canManage } = useSession();
  useHeaderClicksDuringTransitions();

  if (status !== "authenticated") {
    return (
      <div className="flex min-h-dvh items-center justify-center" role="status" aria-live="polite">
        {/* Held back 300ms: a quick session restore goes straight to the app without a loading flash. */}
        <div className="flex animate-delayed-in flex-col items-center gap-4 text-ink">
          <Mark className="size-12 animate-pulse" />
          <p className="text-sm text-muted">{status === "loading" ? "Opening the library…" : "Taking you to sign in…"}</p>
        </div>
      </div>
    );
  }

  const items = canManage ? ADMIN_NAV : MEMBER_NAV;

  return (
    <div className="min-h-dvh animate-fade-in">
      <a
        href="#main"
        className="sr-only z-50 bg-ink px-3 py-2 text-paper focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>

      {/* Named, so it stays put and on top while the pages under it change (see globals.css). On touch
          screens it's solid: blurring what scrolls beneath it costs frames. */}
      <header
        className="sticky top-0 z-40 border-b border-rule bg-paper/85 backdrop-blur-md pointer-coarse:bg-paper pointer-coarse:backdrop-blur-none"
        style={{ viewTransitionName: "site-header" }}
      >
        <div className="mx-auto flex h-(--header) max-w-[92rem] items-center justify-between gap-6 px-4 sm:px-8 lg:px-12">
          <Logo href="/dashboard" />
          <TopNav items={items} className={canManage ? "xl:flex" : "lg:flex"} />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <UserMenu />
            <FullMenu items={items} className={canManage ? "xl:hidden" : "lg:hidden"} />
          </div>
        </div>
      </header>

      <main id="main" className="mx-auto min-w-0 max-w-[92rem] px-4 pb-24 pt-8 sm:px-8 sm:pt-12 short:pt-5 lg:px-12">
        {children}
      </main>
    </div>
  );
}
