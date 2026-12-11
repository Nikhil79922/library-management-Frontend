import { z } from "zod";
import type { SubscriptionPlan, SubscriptionPlanRequest } from "@/lib/api/types";
import { JAVA_INT_MAX } from "@/lib/validation";

/* Mirrors CreateSubscriptionPlanRequest and UpdateSubscriptionPlanRequest (the same rules, bar the update requiring every field). */

const text = (label: string, max: number) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} cannot exceed ${max.toLocaleString("en")} characters`);

const wholeNumber = (label: string, min: number) =>
  z
    .number({ error: `${label} is required` })
    .int(`${label} must be a whole number`)
    .min(min, min === 0 ? `${label} can’t be negative` : `${label} must be at least ${min}`)
    .max(JAVA_INT_MAX, `${label} is too large`);

export const planSchema = z.object({
  planCode: text("Plan code", 50),
  name: text("Name", 100),
  description: text("Description", 1000),
  durationDays: wholeNumber("Length", 1),
  price: z
    .number({ error: "Price is required" })
    .min(0, "Price can’t be negative")
    .refine((v) => /^\d{1,10}(\.\d{1,2})?$/.test(String(v)), "Use up to 10 digits and 2 decimals"),
  currency: z
    .string()
    .trim()
    .regex(/^[A-Z]{3}$/, "Use a three-letter code, such as INR"),
  maxBooksAllowed: wholeNumber("Books at a time", 1),
  maxDaysPerBook: wholeNumber("Days per book", 1),
  displayOrder: wholeNumber("Display order", 0),
  active: z.boolean(),
  featured: z.boolean(),
  badgeText: z.string().trim().max(50, "Badge cannot exceed 50 characters"),
  adminNotes: z.string().trim(),
});

export type PlanFormValues = z.infer<typeof planSchema>;

export const PLAN_FIELDS = Object.keys(planSchema.shape) as Array<keyof PlanFormValues>;

const blank = undefined as unknown as number;

export function planDefaults(plan: SubscriptionPlan | null, nextOrder: number): PlanFormValues {
  if (!plan) {
    return {
      planCode: "",
      name: "",
      description: "",
      durationDays: blank,
      price: blank,
      currency: "INR",
      maxBooksAllowed: blank,
      maxDaysPerBook: blank,
      displayOrder: nextOrder,
      active: true,
      featured: false,
      badgeText: "",
      adminNotes: "",
    };
  }
  return {
    planCode: plan.planCode,
    name: plan.name,
    description: plan.description,
    durationDays: plan.durationDays,
    price: Number(plan.price),
    currency: plan.currency,
    maxBooksAllowed: plan.maxBooksAllowed,
    maxDaysPerBook: plan.maxDaysPerBook,
    displayOrder: plan.displayOrder ?? 0,
    active: plan.active,
    featured: plan.featured,
    badgeText: plan.badgeText ?? "",
    // The API never returns these; the form says what saving does to them.
    adminNotes: "",
  };
}

/** Empty optional text is left out, which the API stores as null. */
export function toPlanRequest(v: PlanFormValues): SubscriptionPlanRequest {
  const { badgeText, adminNotes, ...rest } = v;
  return { ...rest, badgeText: badgeText || undefined, adminNotes: adminNotes || undefined };
}
