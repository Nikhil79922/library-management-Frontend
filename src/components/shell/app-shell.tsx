"use client";

import { Suspense, useEffect, useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { motion } from "motion/react";
import { BookPlus, FileUp, FolderTree, LayoutGrid, Library, LogOut, Menu, UserRound, X } from "lucide-react";
import { Logo, ThemeToggle } from "@/components/brand";
import { RouteTransition } from "@/components/motion/route-transition";
import { Spinner } from "@/components/ui/spinner";
import { useSession, useSignOut } from "@/lib/auth/use-session";
import { wasSignedOutOnPurpose } from "@/lib/auth/session";
import { cn, initials } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
}

const MAIN_NAV: NavItem[] = [
  { href: "/dashboard", label: "Overview", icon: LayoutGrid, exact: true },
  { href: "/books", label: "Catalogue", icon: Library },
  { href: "/genres", label: "Genres", icon: FolderTree },
];

const STAFF_NAV: NavItem[] = [
  { href: "/books/new", label: "Add a book", icon: BookPlus, exact: true },
  { href: "/books/import", label: "Import books", icon: FileUp, exact: true },
];

function isActive(pathname: string | null, item: NavItem) {
  if (!pathname) return false;
  if (item.exact) return pathname === item.href;
  if (item.href === "/books") return pathname.startsWith("/books") && !STAFF_NAV.some((s) => pathname === s.href);
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/**
 * Shown only while a click is waiting on an unprefetched route (prefetched routes skip the pending
 * state). The target lights up after 100ms so instant navigations never flash it.
 */
function PendingHint() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden="true"
      className={cn(
        "absolute inset-0 rounded-md bg-green-soft transition-opacity",
        pending ? "animate-pulse opacity-60 delay-100 duration-200" : "opacity-0 duration-150",
      )}
    />
  );
}

function NavList({
  items,
  onNavigate,
  pathname,
  inDrawer,
}: {
  items: NavItem[];
  onNavigate?: () => void;
  pathname: string | null;
  inDrawer?: boolean;
}) {
  return (
    <ul className="space-y-0.5">
      {items.map((item) => {
        const active = isActive(pathname, item);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex h-10 items-center gap-3 rounded-md px-3 pointer-coarse:h-11 text-[0.9375rem] transition-colors",
                active ? "font-medium text-ink" : "text-ink-soft hover:bg-sunk hover:text-ink",
              )}
            >
              {!active && <PendingHint />}
              {active &&
                (inDrawer ? (
                  // The drawer closes as soon as a link is tapped, so its indicator doesn't travel. It also must not
                  // share a layoutId with the (display:none) desktop sidebar, or it flies in from that element.
                  <span className="absolute inset-0 rounded-md bg-green-soft" />
                ) : (
                  <motion.span
                    layoutId="nav-active"
                    className="absolute inset-0 rounded-md bg-green-soft"
                    transition={{ type: "spring", stiffness: 520, damping: 42, mass: 0.9 }}
                  />
                ))}
              <item.icon className={cn("relative size-4.5", active ? "text-green" : "text-muted")} />
              <span className="relative">{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** usePathname suspends under dynamic routes with Cache Components, so it sits in its own Suspense leaf. */
function ActiveNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return <NavContent pathname={pathname} onNavigate={onNavigate} />;
}

function NavContent({ pathname, onNavigate }: { pathname: string | null; onNavigate?: () => void }) {
  const { canManage } = useSession();
  const inDrawer = onNavigate !== undefined;
  return (
    <nav aria-label="Main" className="space-y-7">
      <NavList items={MAIN_NAV} pathname={pathname} onNavigate={onNavigate} inDrawer={inDrawer} />
      {canManage && (
        <div>
          <p className="mb-2 px-3 text-xs font-medium text-muted">Catalogue tools</p>
          <NavList items={STAFF_NAV} pathname={pathname} onNavigate={onNavigate} inDrawer={inDrawer} />
        </div>
      )}
    </nav>
  );
}

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Suspense fallback={<NavContent pathname={null} onNavigate={onNavigate} />}>
      <ActiveNav onNavigate={onNavigate} />
    </Suspense>
  );
}

function UserMenu() {
  const { user } = useSession();
  const { signOut } = useSignOut();
  if (!user) return null;
  return (
    <Dropdown.Root>
      <Dropdown.Trigger className="flex w-full items-center gap-3 rounded-md p-2 text-left transition-colors hover:bg-sunk data-[state=open]:bg-sunk">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink font-display text-sm text-paper">
          {initials(user.fullName) || "?"}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-ink">{user.fullName}</span>
          <span className="block truncate text-xs text-muted">
            {user.role === "USER" ? "Member" : user.role === "ADMIN" ? "Administrator" : "Librarian"}
          </span>
        </span>
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content
          side="top"
          align="start"
          sideOffset={8}
          className="z-50 min-w-56 origin-(--radix-dropdown-menu-content-transform-origin) rounded-lg border border-rule bg-surface p-1 shadow-pop data-[state=open]:animate-menu-in data-[state=closed]:animate-menu-out"
        >
          <div className="px-3 py-2">
            <p className="truncate text-sm font-medium text-ink">@{user.username}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>
          <Dropdown.Separator className="my-1 h-px bg-rule" />
          <Dropdown.Item asChild>
            <Link href="/account" className="flex h-9 pointer-coarse:h-11 items-center gap-2.5 rounded-md px-3 text-sm text-ink-soft outline-none data-[highlighted]:bg-sunk data-[highlighted]:text-ink">
              <UserRound className="size-4" /> Account
            </Link>
          </Dropdown.Item>
          <Dropdown.Item
            onSelect={() => void signOut()}
            className="flex h-9 pointer-coarse:h-11 cursor-pointer items-center gap-2.5 rounded-md px-3 text-sm text-ink-soft outline-none data-[highlighted]:bg-sunk data-[highlighted]:text-ink"
          >
            <LogOut className="size-4" /> Sign out
          </Dropdown.Item>
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}

/** `headerAction` replaces the theme toggle (the drawer puts its close button there; the top bar has the toggle). */
function SidebarBody({ onNavigate, headerAction }: { onNavigate?: () => void; headerAction?: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-5">
        <Logo href="/dashboard" />
        {headerAction ?? <ThemeToggle />}
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-4">
        <Navigation onNavigate={onNavigate} />
      </div>
      <div className="border-t border-rule p-3">
        <UserMenu />
      </div>
    </div>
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
  const [mobileOpen, setMobileOpen] = useState(false);

  if (status !== "authenticated") {
    return (
      <div className="flex min-h-dvh items-center justify-center" role="status" aria-live="polite">
        {/* Held back 300ms: a quick session restore goes straight to the app without a spinner flash. */}
        <div className="flex animate-delayed-in flex-col items-center gap-3 text-muted">
          <Spinner className="size-6 text-green" />
          <p className="text-sm">{status === "loading" ? "Opening your library…" : "Redirecting to sign in…"}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh animate-fade-in lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-ink px-3 py-2 text-paper focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>

      <aside className="sticky top-0 hidden h-dvh border-r border-rule bg-surface/70 lg:block">
        <SidebarBody />
      </aside>

      {/* Mobile top bar + drawer */}
      <div className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-rule bg-paper/85 px-4 backdrop-blur lg:hidden">
        <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
          <Dialog.Trigger className="-ml-2 inline-flex size-11 items-center justify-center rounded-md text-ink-soft transition-[background-color,scale] duration-150 hover:bg-sunk active:scale-90 active:duration-75" aria-label="Open menu">
            <Menu className="size-5" />
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 bg-[#0b1410]/45 data-[state=open]:animate-overlay-in data-[state=closed]:animate-overlay-out" />
            <Dialog.Content className="fixed inset-y-0 left-0 z-50 w-[min(18rem,85vw)] border-r border-rule bg-surface shadow-pop focus:outline-none data-[state=open]:animate-sheet-in data-[state=closed]:pointer-events-none data-[state=closed]:animate-sheet-out">
              <Dialog.Title className="sr-only">Menu</Dialog.Title>
              <Dialog.Description className="sr-only">Main navigation</Dialog.Description>
              <SidebarBody
                onNavigate={() => setMobileOpen(false)}
                headerAction={
                  <Dialog.Close
                    className="-mr-2 inline-flex size-9 items-center justify-center rounded-md text-muted pointer-coarse:size-11 transition-[background-color,color,scale] duration-150 hover:bg-sunk hover:text-ink active:scale-90 active:duration-75"
                    aria-label="Close menu"
                  >
                    <X className="size-4" />
                  </Dialog.Close>
                }
              />
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        <Logo href="/dashboard" />
        <ThemeToggle className="-mr-2" />
      </div>

      <main id="main" className="min-w-0 px-4 pb-16 pt-6 sm:px-8 sm:pt-10 lg:px-12">
        <RouteTransition className="mx-auto max-w-6xl">{children}</RouteTransition>
      </main>
    </div>
  );
}
