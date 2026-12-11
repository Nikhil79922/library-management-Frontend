import { z } from "zod";

/** The API stores at most 1,000 characters of notes on a loan. */
export const MAX_NOTES = 1000;
/** Notes on a damaged or lost book also become the fine's reason, which holds 500. */
export const MAX_FINE_REASON = 500;

export const notesSchema = z.string().trim().max(MAX_NOTES, "Notes cannot exceed 1,000 characters");

const DAY_MS = 86_400_000;

export function dueAfter(days: number, now = Date.now()) {
  return new Date(now + days * DAY_MS).toISOString();
}
