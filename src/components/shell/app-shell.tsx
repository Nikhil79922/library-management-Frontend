"use client";

import { Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { MotionConfig } from "motion/react";
import {
  BadgeIndianRupee,
  BookMarked,
  BookOpen,
  CalendarClock,
  ClipboardList,
  House,
  IdCard,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  ReceiptText,
  Search,
  Tags,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { Logo, Mark, ThemeToggle } from "@/components/brand";
import { CalmContext } from "@/components/shell/calm";
import { useSession, useSignOut } from "@/lib/auth/use-session";
import { wasSignedOutOnPurpose } from "@/lib/auth/session";
import { cn, initials } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
}

const MEMBER_NAV: NavItem[] = [
  { href: "/dashboard", label: "Home" },
  { href: "/books", label: "Catalogue" },
  { href: "/genres", label: "Genres" },
  { href: "/loans", label: "Loans" },
  { href: "/fines", label: "Fines" },
  { href: "/membership", label: "Membership" },
];

interface StaffItem extends NavItem {
  icon: LucideIcon;
}

/** Phones: the members' tab bar. Genres open from the catalogue, so its tab stays lit there too. */
const MEMBER_TABS: Array<StaffItem & { also?: string[] }> = [
  { href: "/dashboard", label: "Home", icon: House },
  { href: "/books", label: "Catalogue", icon: BookOpen, also: ["/genres"] },
  { href: "/loans", label: "Loans", icon: BookMarked },
  { href: "/fines", label: "Fines", icon: ReceiptText },
  { href: "/membership", label: "Membership", icon: IdCard },
];

/** The staff side's sidebar, in groups. */
const STAFF_NAV: Array<{ group: string | null; items: StaffItem[] }> = [
  { group: null, items: [{ href: "/dashboard", label: "Overview", icon: LayoutDashboard }] },
  {
    group: "Library",
    items: [
      { href: "/books", label: "Catalogue", icon: BookOpen },
      { href: "/genres", label: "Genres", icon: Tags },
    ],
  },
  {
    group: "Circulation",
    items: [
      { href: "/desk/loans", label: "Loans", icon: ClipboardList },
      { href: "/desk/fines", label: "Fines", icon: ReceiptText },
    ],
  },
  {
    group: "Membership",
    items: [
      { href: "/desk/members", label: "Members", icon: Users },
      { href: "/desk/subscriptions", label: "Subscriptions", icon: CalendarClock },
      { href: "/desk/plans", label: "Plans", icon: Layers },
    ],
  },
  { group: "Finance", items: [{ href: "/desk/payments", label: "Payments", icon: BadgeIndianRupee }] },
];

/** Read by the boot script in layout.tsx. */
const CONSOLE_HINT = "Folio-console";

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
      if (link) mark.style.transform = `translateX(${link.offsetLeft + 12}px) scaleX(${(link.offsetWidth - 24) / 100})`;
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(ul);
    return () => ro.disconnect();
  }, [pathname, items]);

  return (
    <ul ref={list} className="relative flex items-stretch gap-1">
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <li key={item.href} className="flex">
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              // Padding (given back as margin) so the whole height of the bar around a word is the link.
              className={cn("static flex items-center px-3 text-sm font-medium transition-colors duration-150", active ? "text-ink" : "text-muted hover:text-ink")}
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
        className="pointer-events-none absolute -bottom-px left-0 h-0.5 w-[100px] origin-left bg-accent opacity-0 transition-transform duration-500 ease-expo"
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
      const bars = [...document.querySelectorAll<HTMLElement>("header.sticky, nav[data-tabbar]")];
      if (bars.length === 0 || bars.some((bar) => bar.contains(e.target as Node))) return;
      const link = bars.flatMap((bar) => [...bar.querySelectorAll("a")]).find((a) => {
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
  "flex h-9 pointer-coarse:h-11 cursor-pointer items-center gap-2.5 rounded-md px-3 text-sm text-ink-soft outline-none data-[highlighted]:bg-sunk data-[highlighted]:text-ink";

function UserMenu() {
  const { user } = useSession();
  const { signOut } = useSignOut();
  if (!user) return null;
  return (
    <Dropdown.Root modal={false}>
      <Dropdown.Trigger
        aria-label={`Account menu for ${user.fullName}`}
        className="flex size-8 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent ring-1 ring-accent/20 transition-shadow duration-150 hover:ring-accent/50 data-[state=open]:ring-accent/60 pointer-coarse:size-11"
      >
        {initials(user.fullName) || "?"}
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content
          align="end"
          sideOffset={10}
          className="z-50 min-w-60 origin-(--radix-dropdown-menu-content-transform-origin) rounded-lg border border-rule bg-surface p-1 shadow-pop data-[state=open]:animate-menu-in data-[state=closed]:animate-menu-out"
        >
          <div className="px-3 pb-2 pt-3">
            <p className="truncate text-sm font-semibold text-ink">{user.fullName}</p>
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

  // The staff console's palette and type, without entrance animations (see .calm in globals.css). Set before
  // paint, and remembered so the boot script in layout.tsx can apply it on the next load straight away.
  useLayoutEffect(() => {
    if (status !== "authenticated") return;
    document.documentElement.classList.toggle("calm", canManage);
    try {
      if (canManage) localStorage.setItem(CONSOLE_HINT, "1");
      else localStorage.removeItem(CONSOLE_HINT);
    } catch {
      /* storage blocked */
    }
    return () => document.documentElement.classList.remove("calm");
  }, [canManage, status]);

  if (status !== "authenticated") {
    return (
      <div className="flex min-h-dvh items-center justify-center" role="status" aria-live="polite">
        {/* Held back 300ms: a quick session restore goes straight to the app without a loading flash. */}
        <div className="flex animate-delayed-in flex-col items-center gap-4 text-ink">
          <Mark className="size-10 animate-pulse" />
          <p className="text-sm text-muted">{status === "loading" ? "Opening the library…" : "Taking you to sign in…"}</p>
        </div>
      </div>
    );
  }

  return canManage ? <StaffShell>{children}</StaffShell> : <MemberShell>{children}</MemberShell>;
}

const skipLink = "sr-only z-50 rounded-md bg-ink px-3 py-2 text-paper focus:not-sr-only focus:fixed focus:left-3 focus:top-3";

function MemberShell({ children }: { children: React.ReactNode }) {
  useHeaderClicksDuringTransitions();
  return (
    <div className="min-h-dvh animate-fade-in">
      <a href="#main" className={skipLink}>
        Skip to content
      </a>

      {/* Named, so it stays put and on top while the pages under it change (see globals.css). On touch
          screens it's solid: blurring what scrolls beneath it costs frames. */}
      <header
        className="sticky top-0 z-40 border-b border-rule bg-surface/90 backdrop-blur-md pointer-coarse:bg-surface pointer-coarse:backdrop-blur-none"
        style={{ viewTransitionName: "site-header" }}
      >
        <div className="mx-auto flex h-(--header) max-w-[80rem] items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-8 self-stretch">
            <Logo href="/dashboard" />
            <TopNav items={MEMBER_NAV} className="lg:flex" />
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Suspense fallback={null}>
              <HeaderSearch />
            </Suspense>
            <ThemeToggle />
            <UserMenu />
          </div>
        </div>
      </header>

      <main id="main" className="mx-auto min-w-0 max-w-[80rem] px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-7 sm:px-6 sm:pt-10 short:pt-5 lg:px-8 lg:pb-24">
        {children}
      </main>

      <TabBar />
    </div>
  );
}

/**
 * Search the catalogue from anywhere. Wide screens get the field; narrower ones a button to the catalogue,
 * where the search field waits. Not shown on the catalogue itself, which has its own.
 */
function HeaderSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const [value, setValue] = useState("");
  if (pathname === "/books") return null;
  return (
    <>
      <form
        role="search"
        className="relative hidden md:block"
        onSubmit={(e) => {
          e.preventDefault();
          const q = value.trim();
          router.push(q ? `/books?q=${encodeURIComponent(q)}` : "/books");
          setValue("");
        }}
      >
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-label="Search the catalogue"
          placeholder="Search titles or authors"
          className="h-9 w-52 rounded-full border border-rule bg-paper pl-9 pr-4 text-sm text-ink outline-none transition-[width,border-color,background-color] duration-200 ease-settle placeholder:text-muted hover:border-rule-strong focus:w-72 focus:border-accent focus:bg-surface xl:w-60 xl:focus:w-80"
        />
      </form>
      <Link
        href="/books"
        aria-label="Search the catalogue"
        className="inline-flex size-9 items-center justify-center rounded-md text-ink-soft transition-colors hover:bg-sunk hover:text-ink md:hidden pointer-coarse:size-11"
      >
        <Search className="size-[1.125rem]" aria-hidden="true" />
      </Link>
    </>
  );
}

/** Phones and tablets: the main places sit under the thumb. Named so it stays put while pages change. */
function TabBar() {
  return (
    <nav
      aria-label="Main"
      data-tabbar=""
      className="fixed inset-x-0 bottom-0 z-40 border-t border-rule bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md pointer-coarse:bg-surface pointer-coarse:backdrop-blur-none lg:hidden"
      style={{ viewTransitionName: "site-tabs" }}
    >
      <Suspense fallback={<TabLinks pathname={null} />}>
        <ActiveTabs />
      </Suspense>
    </nav>
  );
}

function ActiveTabs() {
  return <TabLinks pathname={usePathname()} />;
}

function TabLinks({ pathname }: { pathname: string | null }) {
  return (
    <ul className="mx-auto grid h-16 max-w-xl grid-cols-5 short:h-13">
      {MEMBER_TABS.map(({ href, label, icon: Icon, also }) => {
        const active = isActive(pathname, href) || (also ?? []).some((h) => isActive(pathname, h));
        return (
          <li key={href} className="flex">
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex flex-1 flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium transition-colors duration-150",
                active ? "text-accent" : "text-muted hover:text-ink",
              )}
            >
              <span aria-hidden="true" className={cn("absolute inset-x-4 top-0 h-0.5 rounded-b-full bg-accent transition-opacity duration-200", active ? "opacity-100" : "opacity-0")} />
              <Icon className="size-5" strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------------- Staff ---------------- */

const flatStaffNav = STAFF_NAV.flatMap(({ group, items }) => items.map((item) => ({ ...item, group })));

function StaffNavLinks({ pathname, onNavigate }: { pathname: string | null; onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="flex flex-col gap-5 px-3 py-4">
      {STAFF_NAV.map(({ group, items }) => (
        <div key={group ?? "top"}>
          {group && <p className="eyebrow mb-1 px-2.5">{group}</p>}
          <ul className="flex flex-col gap-0.5">
            {items.map((item) => {
              const active = isActive(pathname, item.href);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors duration-100 pointer-coarse:h-11",
                      active ? "bg-accent-soft font-medium text-accent" : "text-ink-soft hover:bg-sunk hover:text-ink",
                    )}
                  >
                    <Icon className={cn("size-4 shrink-0", active ? "text-accent" : "text-muted")} aria-hidden="true" />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function ActiveStaffNav({ onNavigate }: { onNavigate?: () => void }) {
  return <StaffNavLinks pathname={usePathname()} onNavigate={onNavigate} />;
}

/** usePathname suspends under dynamic routes with Cache Components, so each use sits in its own Suspense leaf. */
function StaffNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Suspense fallback={<StaffNavLinks pathname={null} />}>
      <ActiveStaffNav onNavigate={onNavigate} />
    </Suspense>
  );
}

function StaffBrand() {
  return (
    <div className="flex h-14 shrink-0 items-center gap-2 border-b border-rule px-5">
      <Logo href="/dashboard" />
      <span className="rounded border border-rule-strong px-1.5 text-[0.6875rem] font-medium leading-5 text-muted">Admin</span>
    </div>
  );
}

/** Small screens: the sidebar slides in from the left. */
function StaffDrawer() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        aria-label="Open menu"
        className="-ml-1.5 inline-flex size-9 items-center justify-center rounded-md text-ink-soft transition-colors hover:bg-sunk hover:text-ink pointer-coarse:size-11 lg:hidden"
      >
        <Menu className="size-5" aria-hidden="true" />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#0c111d]/40 data-[state=open]:animate-overlay-in data-[state=closed]:animate-overlay-out dark:bg-black/60" />
        <Dialog.Content className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col overflow-y-auto border-r border-rule bg-surface shadow-pop focus:outline-none data-[state=open]:animate-drawer-in data-[state=closed]:animate-drawer-out">
          <Dialog.Title className="sr-only">Menu</Dialog.Title>
          <Dialog.Description className="sr-only">Main navigation</Dialog.Description>
          <div className="relative">
            <StaffBrand />
            <Dialog.Close aria-label="Close menu" className="absolute right-2 top-2.5 inline-flex size-9 items-center justify-center rounded-md text-muted hover:bg-sunk hover:text-ink pointer-coarse:size-11 pointer-coarse:top-1.5">
              <X className="size-4" />
            </Dialog.Close>
          </div>
          <StaffNav onNavigate={() => setOpen(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function CrumbsFor({ pathname }: { pathname: string | null }) {
  const item = flatStaffNav.filter((i) => isActive(pathname, i.href)).sort((a, b) => b.href.length - a.href.length)[0];
  if (!item) return null;
  return (
    <p className="flex min-w-0 items-center gap-1.5 text-sm">
      {item.group && (
        <>
          <span className="text-muted">{item.group}</span>
          <span className="text-rule-strong" aria-hidden="true">
            /
          </span>
        </>
      )}
      <span className="truncate font-medium text-ink">{item.label}</span>
    </p>
  );
}

function ActiveCrumbs() {
  return <CrumbsFor pathname={usePathname()} />;
}

/**
 * The staff side: a fixed sidebar of sections, a slim bar with where you are, and the page in a wide
 * column. No page transitions or smooth scrolling; motion components run reduced.
 */
function StaffShell({ children }: { children: React.ReactNode }) {
  return (
    <CalmContext value={true}>
      <MotionConfig reducedMotion="always">
        <div className="min-h-dvh bg-paper lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
          <a href="#main" className={skipLink}>
            Skip to content
          </a>
          <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto border-r border-rule bg-surface lg:flex">
            <StaffBrand />
            <StaffNav />
          </aside>
          <div className="flex min-w-0 flex-col">
            <header className="sticky top-0 z-40 flex h-14 shrink-0 items-center gap-3 border-b border-rule bg-surface px-4 sm:px-6 lg:px-8">
              <StaffDrawer />
              <span className="lg:hidden">
                <Logo href="/dashboard" />
              </span>
              <div className="hidden min-w-0 flex-1 lg:block">
                <Suspense fallback={null}>
                  <ActiveCrumbs />
                </Suspense>
              </div>
              <div className="ml-auto flex items-center gap-1.5">
                <ThemeToggle />
                <UserMenu />
              </div>
            </header>
            <main id="main" className="w-full min-w-0 max-w-[100rem] flex-1 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
              {children}
            </main>
          </div>
        </div>
      </MotionConfig>
    </CalmContext>
  );
}
