import { z } from "zod";

/** Charges mirror @DecimalMin("0.01") @Digits(integer = 8, fraction = 2) on the loan DTOs. Kept as text so the field can be empty. */
export function chargeProblem(value: string, what: string): string | null {
  const v = value.trim();
  if (v === "") return `${what} is required`;
  if (!/^\d+(\.\d+)?$/.test(v)) return "Use numbers only, for example 250 or 249.50";
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(v)) return "Use at most 8 digits and 2 decimals";
  if (Number(v) <= 0) return `${what} must be greater than 0`;
  return null;
}

/** The API stores at most 1,000 characters of notes on a loan. */
export const MAX_NOTES = 1000;
/** Notes on a damaged or lost book also become the fine's reason, which holds 500. */
export const MAX_FINE_REASON = 500;

export const notesSchema = z.string().trim().max(MAX_NOTES, "Notes cannot exceed 1,000 characters");

const DAY_MS = 86_400_000;

/** The late fine the library adds when an overdue book is checked in or reported lost: ₹5 per started day, at most ₹500. */
export function lateFine(dueDate: string, now = Date.now()) {
  const late = now - new Date(dueDate).getTime();
  if (!(late > 0)) return null;
  const days = Math.ceil(Math.floor(late / 1000) / (DAY_MS / 1000));
  return days > 0 ? { days, amount: Math.min(500, days * 5) } : null;
}

export function dueAfter(days: number, now = Date.now()) {
  return new Date(now + days * DAY_MS).toISOString();
}
