import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const dateFmt = new Intl.DateTimeFormat("en", { year: "numeric", month: "short", day: "numeric" });
const yearFmt = new Intl.DateTimeFormat("en", { year: "numeric" });
const numFmt = new Intl.NumberFormat("en");
const moneyFmt = new Intl.NumberFormat("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Parse "YYYY-MM-DD" as a local date (avoids timezone day-shift). */
function parseDate(value: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (m && value.length === 10) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(value);
}

export function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const d = parseDate(value);
  return Number.isNaN(d.getTime()) ? "—" : dateFmt.format(d);
}

export function formatYear(value: string | null | undefined) {
  if (!value) return "";
  const d = parseDate(value);
  return Number.isNaN(d.getTime()) ? "" : yearFmt.format(d);
}

export function formatNumber(n: number | null | undefined) {
  return n === null || n === undefined ? "—" : numFmt.format(n);
}

/** The backend stores price without a currency, so we show the amount only. */
export function formatPrice(n: number | null | undefined) {
  return n === null || n === undefined ? "—" : moneyFmt.format(n);
}

export function todayIso() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

/** Only allow same-origin relative redirects (prevents open-redirects via ?next=). */
export function safeNext(next: string | null | undefined, fallback = "/dashboard") {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  // Browsers strip tabs/newlines while parsing URLs ("/<TAB>/evil" becomes "//evil"), so check the resolved origin too.
  if (/[\u0000-\u001F\u007F]/.test(next)) return fallback;
  try {
    const base = "http://same.invalid";
    if (new URL(next, base).origin !== base) return fallback;
  } catch {
    return fallback;
  }
  return next;
}

export function maskEmail(email: string) {
  const [user, domain] = email.split("@");
  if (!user || !domain) return email;
  const visible = user.slice(0, Math.min(2, user.length));
  return `${visible}${"•".repeat(Math.max(1, user.length - visible.length))}@${domain}`;
}

export function greeting(date = new Date()) {
  const h = date.getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}
