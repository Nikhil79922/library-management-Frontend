import { Badge, type Tone } from "@/components/ui/misc";
import type { BookLoan, FineStatus, FineType, LoanStatus, PaymentGateway, PaymentStatus, PaymentType, Refund, RefundStatus } from "@/lib/api/types";

/* Every status word the library uses, in one place, so a loan is never "Late" on one page and "Overdue" on another. */

export const LOAN_STATUS: Record<LoanStatus, { label: string; tone: Tone }> = {
  CHECKED_OUT: { label: "On loan", tone: "accent" },
  OVERDUE: { label: "Overdue", tone: "danger" },
  RETURNED: { label: "Returned", tone: "ok" },
  LOST: { label: "Lost", tone: "danger" },
  DAMAGED: { label: "Returned damaged", tone: "warn" },
};

/** Still out, and so can be renewed, returned or reported lost. */
export const isOpenLoan = (loan: Pick<BookLoan, "status">) => loan.status === "CHECKED_OUT" || loan.status === "OVERDUE";

/** The status column can lag a few minutes behind: a CHECKED_OUT loan past its due date is overdue (the API's `overdue` flag says so). */
export function loanStatus(loan: Pick<BookLoan, "status" | "overdue">): LoanStatus {
  return isOpenLoan(loan) && loan.overdue ? "OVERDUE" : loan.status;
}

export function LoanBadge({ loan }: { loan: Pick<BookLoan, "status" | "overdue"> }) {
  const s = LOAN_STATUS[loanStatus(loan)];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

export const FINE_STATUS: Record<FineStatus, { label: string; tone: Tone }> = {
  PENDING: { label: "To pay", tone: "warn" },
  PAID: { label: "Paid", tone: "ok" },
  WAIVED: { label: "Waived", tone: "neutral" },
};

export function FineBadge({ status }: { status: FineStatus }) {
  return <Badge tone={FINE_STATUS[status].tone}>{FINE_STATUS[status].label}</Badge>;
}

export const FINE_TYPE: Record<FineType, string> = {
  OVERDUE: "Late return",
  DAMAGE: "Damage",
  LOST: "Lost book",
};

export const PAYMENT_STATUS: Record<PaymentStatus, { label: string; tone: Tone }> = {
  PENDING: { label: "Waiting", tone: "warn" },
  PROCESSING: { label: "Processing", tone: "warn" },
  CONFIRMED: { label: "Confirmed", tone: "ok" },
  FAILED: { label: "Failed", tone: "danger" },
  CANCELLED: { label: "Cancelled", tone: "neutral" },
  EXPIRED: { label: "Expired", tone: "neutral" },
};

export function PaymentBadge({ status }: { status: PaymentStatus }) {
  return <Badge tone={PAYMENT_STATUS[status].tone}>{PAYMENT_STATUS[status].label}</Badge>;
}

/** How a refund went, or goes, back to the member. */
export function refundRoute({ method, paymentGateway }: Pick<Refund, "method" | "paymentGateway">) {
  if (!paymentGateway) return "at the desk";
  return method === "GATEWAY" ? `through ${GATEWAY[paymentGateway]}` : "another way";
}

export const REFUND_STATUS: Record<RefundStatus, { label: string; tone: Tone }> = {
  PENDING: { label: "Waiting", tone: "warn" },
  PROCESSING: { label: "On its way", tone: "warn" },
  COMPLETED: { label: "Refunded", tone: "ok" },
  FAILED: { label: "Failed", tone: "danger" },
};

export function RefundBadge({ status }: { status: RefundStatus }) {
  return <Badge tone={REFUND_STATUS[status].tone}>{REFUND_STATUS[status].label}</Badge>;
}

export const PAYMENT_TYPE: Record<PaymentType, string> = {
  FINE: "Fine",
  MEMBERSHIP: "Membership",
  LOST_BOOK_PENALTY: "Lost book",
  DAMAGED_BOOK_PENALTY: "Damaged book",
  REFUND: "Refund",
};

export const GATEWAY: Record<PaymentGateway, string> = { RAZORPAY: "Razorpay", STRIPE: "Stripe" };
