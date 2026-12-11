import type { Fine } from "@/lib/api/types";
import { formatMoney } from "@/lib/utils";

/** Rupees to whole paise, so 0.1 + 0.2 never shows up in somebody's bill. */
const paise = (rupees: number) => Math.round(rupees * 100);

/** Amounts mirror @DecimalMin("0.01") @Digits(integer = 8, fraction = 2) on the DTOs. Kept as text so the field can be empty. */
export function chargeProblem(value: string, what: string, max?: number): string | null {
  const v = value.trim();
  if (v === "") return `${what} is required`;
  if (!/^\d+(\.\d+)?$/.test(v)) return "Use numbers only, for example 250 or 249.50";
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(v)) return "Use at most 8 digits and 2 decimals";
  if (Number(v) <= 0) return `${what} must be greater than 0`;
  if (max !== undefined && paise(Number(v)) > paise(max)) return `${what} can’t be more than ${formatMoney(max)}`;
  return null;
}

/** Part of a fine paid online. Neither the part nor what it leaves can be under ₹1: the gateways won't take it. */
export function partPaymentProblem(value: string, owed: number): string | null {
  const problem = chargeProblem(value, "Amount", owed);
  if (problem) return problem;
  const part = paise(Number(value));
  const rest = paise(owed) - part;
  if (part < 100) return "Pay at least ₹1";
  if (rest > 0 && rest < 100) return "Leave at least ₹1 to pay, or pay it all";
  return null;
}

/** What the library still holds of the money paid for a fine, and so could give back. */
export const moneyKept = (fine: Pick<Fine, "paidAmount" | "refundedAmount">) =>
  (paise(fine.paidAmount) - paise(fine.refundedAmount)) / 100;

/** Only a settled fine can be refunded; one still owed is waived first. */
export const refundable = (fine: Pick<Fine, "status" | "paidAmount" | "refundedAmount">) => (fine.status === "PENDING" ? 0 : moneyKept(fine));

/** An online payment that has been started but hasn't come through. */
export const payingOnline = (fine: Pick<Fine, "status" | "paymentStatus">) =>
  fine.status === "PENDING" && (fine.paymentStatus === "PENDING" || fine.paymentStatus === "PROCESSING");
