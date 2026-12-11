import { z } from "zod";
import { todayIso } from "./utils";

/* Mirrors the Bean Validation constraints of the backend DTOs. */

/** Java `Integer.MAX_VALUE`: larger numbers can't be deserialised into the DTOs' Integer fields. */
export const JAVA_INT_MAX = 2_147_483_647;

/** @NotBlank rejects strings that are empty or only whitespace. */
const notBlank = (v: string) => v.trim().length > 0;

/** A real calendar date in the YYYY-MM-DD form Jackson expects for LocalDate. */
export function isIsoDate(value: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

export const otpSchema = z.string().regex(/^\d{6}$/, "Enter the 6-digit code");
export const emailSchema = z
  .string()
  .trim()
  .min(1, "Email is required")
  .max(254, "Email must not exceed 254 characters")
  .email("Enter a valid email address");
export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(72, "Use 72 characters or fewer")
  .refine(notBlank, "A password can't be only spaces");
export const phoneSchema = z
  .string()
  .trim()
  .regex(/^[0-9]{6,15}$/, "Enter 6–15 digits, without spaces or the country code");

export const loginSchema = z.object({
  usernameOrEmail: z.string().trim().min(1, "Enter your username or email"),
  password: z.string().refine(notBlank, "Enter your password"),
});

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be 2–100 characters").max(100, "Full name must be 2–100 characters"),
  username: z
    .string()
    .trim()
    .min(3, "Username must be 3–20 characters")
    .max(20, "Username must be 3–20 characters")
    .regex(/^[a-zA-Z0-9_]+$/, "Use only letters, numbers and underscores"),
  email: emailSchema,
  password: passwordSchema,
  countryIso: z.string().min(2, "Choose a country"),
  phone: phoneSchema,
});

export const phoneRegistrationSchema = z.object({
  countryIso: z.string().min(2, "Choose a country"),
  phone: phoneSchema,
});

const optionalTrimmed = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} must not exceed ${max} characters`)
    .optional()
    .or(z.literal(""));

const intField = (label: string, min: number, max = JAVA_INT_MAX) =>
  z
    .number({ error: `${label} is required` })
    .int(`${label} must be a whole number`)
    .min(min, `${label} must be at least ${min}`)
    .max(max, `${label} cannot exceed ${max.toLocaleString("en")}`);

const bookFields = z.object({
  isbn: z
    .string()
    .trim()
    .min(1, "ISBN is required")
    .regex(/^(?:[0-9]{9}[0-9X]|[0-9]{13})$/, "Use ISBN-10 or ISBN-13 digits, without hyphens"),
  title: z.string().trim().min(2, "Title must be 2–200 characters").max(200, "Title must be 2–200 characters"),
  author: z.string().trim().min(2, "Author must be 2–150 characters").max(150, "Author must be 2–150 characters"),
  genreId: z.number({ error: "Choose a genre" }).int().positive("Choose a genre"),
  publisher: optionalTrimmed(150, "Publisher"),
  publishedDate: z
    .string()
    .min(1, "Published date is required")
    .refine(isIsoDate, "Use a real date in the YYYY-MM-DD format")
    .refine((v) => v <= todayIso(), "Published date can't be in the future"),
  language: z.string().trim().min(1, "Language is required").max(50, "Language must not exceed 50 characters"),
  pages: intField("Pages", 1, 100000),
  description: z
    .string()
    .trim()
    .min(10, "Description must be 10–2,000 characters")
    .max(2000, "Description must be 10–2,000 characters"),
  totalCopies: intField("Total copies", 1),
  availableCopies: intField("Available copies", 0),
  price: z
    .number({ error: "Price is required" })
    .gt(0, "Price must be greater than 0")
    .refine((v) => /^\d{1,10}(\.\d{1,2})?$/.test(String(v)), "Use up to 10 digits and 2 decimal places"),
  coverImageUrl: z
    .string()
    .trim()
    .max(500, "Cover image URL must not exceed 500 characters")
    .refine((v) => v === "" || /^https?:\/\//i.test(v), "Use a full http(s) URL")
    .optional()
    .or(z.literal("")),
  active: z.boolean().optional(),
});

const availableWithinTotal = (b: { availableCopies: number; totalCopies: number }) => b.availableCopies <= b.totalCopies;
const tooManyAvailable = { path: ["availableCopies"], message: "Available copies can't exceed total copies" };

export const bookSchema = bookFields.refine(availableWithinTotal, tooManyAvailable);

/** A book already in the catalogue can be down to none, once every copy is lost or damaged. */
export const bookUpdateSchema = bookFields.extend({ totalCopies: intField("Total copies", 0) }).refine(availableWithinTotal, tooManyAvailable);

export type BookFormValues = z.infer<typeof bookSchema>;

export const genreSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Code is required")
    .max(30, "Code cannot exceed 30 characters")
    .regex(/^[A-Z0-9_-]+$/, "Use uppercase letters, numbers, hyphens or underscores"),
  name: z.string().trim().min(2, "Name must be 2–100 characters").max(100, "Name must be 2–100 characters"),
  description: z.string().trim().max(500, "Description cannot exceed 500 characters").optional().or(z.literal("")),
  displayOrder: z
    .number({ error: "Display order is required" })
    .int("Display order must be a whole number")
    .min(0, "Display order can't be negative")
    .max(JAVA_INT_MAX, "Display order is too large"),
  active: z.boolean(),
  parentGenreId: z.number().int().positive().nullable(),
});

export type GenreFormValues = z.infer<typeof genreSchema>;
