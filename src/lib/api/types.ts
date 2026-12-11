/**
 * Types mirror the Spring Boot DTOs exactly (com.nikkssy.library_management.dto.*).
 * Java LocalDate -> "YYYY-MM-DD", LocalDateTime -> ISO string, BigDecimal -> number.
 */

export type Role = "USER" | "ADMIN" | "LIBRARIAN";

export interface SuccessResponse<T> {
  success: boolean;
  message: string;
  data: T;
  timestamp: string;
  status: number;
}

export interface ErrorBody {
  success: false;
  message: string;
  timestamp: string;
  status: number;
  path: string;
  fieldsErrors?: Record<string, string>;
}

export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}

/* ---------- Auth ---------- */

export interface UserResponse {
  id: number | null;
  fullName: string;
  username: string;
  email: string;
  phone: string | null;
  countryCode: string | null;
  country: string | null;
  countrySortCode: string | null;
  emailVerified: boolean | null;
  phoneVerified: boolean | null;
  enabled: boolean | null;
  role: Role;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface AuthResponse {
  accessToken: string;
  tokenType: string;
  user: UserResponse;
}

export interface RegistrationResponse {
  email: string;
  emailVerified: boolean;
  phoneVerified: boolean;
}

export interface RegisterRequest {
  fullName: string;
  username: string;
  email: string;
  password: string;
  phone?: string;
  countryCode?: string;
  country?: string;
  countrySortCode?: string;
}

export interface RegisterPhoneRequest {
  country: string;
  countryCode: string;
  countrySortCode: string;
  phone: string;
}

export interface LoginRequest {
  usernameOrEmail: string;
  password: string;
}

/* ---------- Books ---------- */

export interface BookResponse {
  id: number;
  isbn: string;
  title: string;
  author: string;
  genreId: number;
  genreName: string;
  publisher: string | null;
  publishedDate: string;
  language: string;
  pages: number;
  description: string;
  totalCopies: number;
  availableCopies: number;
  price: number;
  coverImageUrl: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBookRequest {
  isbn: string;
  title: string;
  author: string;
  genreId: number;
  publisher?: string;
  publishedDate: string;
  language: string;
  pages: number;
  description: string;
  totalCopies: number;
  availableCopies: number;
  price: number;
  coverImageUrl?: string;
}

export type UpdateBookRequest = Partial<CreateBookRequest> & { active?: boolean };

/** Query params accepted by GET /api/books/search (BookSearchSpecification + Pageable). */
export interface BookSearchParams {
  searchTerm?: string;
  isbn?: string;
  title?: string;
  author?: string;
  genreId?: number;
  publisher?: string;
  language?: string;
  minPrice?: number;
  maxPrice?: number;
  publishedAfter?: string;
  publishedBefore?: string;
  minPages?: number;
  maxPages?: number;
  active?: boolean;
  page?: number;
  size?: number;
  /** Spring Pageable sort, e.g. "title,asc" */
  sort?: string;
}

/* ---------- Genres ---------- */

export interface SubGenreResponse {
  id: number;
  code: string;
  name: string;
  displayOrder: number;
  active: boolean;
}

export interface GenreResponse {
  id: number;
  code: string;
  name: string;
  description: string | null;
  displayOrder: number;
  active: boolean;
  parentGenreId: number | null;
  subGenres: SubGenreResponse[];
  createdDate: string;
  updatedDate: string;
}

export interface GenreRequest {
  code: string;
  name: string;
  description?: string | null;
  displayOrder: number;
  active: boolean;
  parentGenreId?: number | null;
}

/* ---------- Users (admin) ---------- */

export interface UserListItem {
  id: number;
  fullName: string;
  username: string;
  email: string;
  enabled: boolean;
  role: Role;
}

/* ---------- Book loans ---------- */

export type LoanStatus = "CHECKED_OUT" | "RETURNED" | "OVERDUE" | "LOST" | "DAMAGED";
export type LoanType = "CHECKOUT" | "RENEWAL" | "RETURN";
export type BookCondition = "GOOD" | "DAMAGED";

export interface BookLoan {
  id: number;
  userId: number;
  bookId: number;
  type: LoanType;
  status: LoanStatus;
  checkoutDate: string;
  dueDate: string;
  actualReturnDate: string | null;
  renewalCount: number;
  maxRenewalCount: number;
  notes: string | null;
  overdue: boolean;
  overdueDays: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateLoanRequest {
  bookId: number;
  type: LoanType;
  requestedDurationDays: number;
  notes?: string;
}

export interface ReturnLoanRequest {
  notes?: string;
  condition?: BookCondition;
  /** Required and > 0 when DAMAGED; rejected when GOOD. */
  damageFine?: number;
}

export interface MarkLostRequest {
  replacementCharge: number;
  notes?: string;
}

/**
 * Filters GET /api/admin/book-loans/search acts on. The DTO also declares `search` and date
 * ranges, but BookLoanSpecifications ignores them, so the UI doesn't offer them.
 */
export interface LoanSearchParams {
  userId?: number;
  bookId?: number;
  status?: LoanStatus;
  overdue?: boolean;
}

/* ---------- Fines ---------- */

export type FineType = "OVERDUE" | "DAMAGE" | "LOST";
export type FineStatus = "PENDING" | "PAID" | "WAIVED";
export type FineSettlementSource = "ADMIN_DESK" | "ONLINE_PAYMENT" | "ADMIN_WAIVER";

export interface Fine {
  id: number;
  userId: number;
  bookLoanId: number;
  bookTitle: string;
  type: FineType;
  amount: number;
  status: FineStatus;
  reason: string | null;
  settledDate: string | null;
  settlementSource: FineSettlementSource | null;
  paymentId: number | null;
  createdAt: string;
}

export interface FineSummary {
  totalPending: number;
  pendingCount: number;
  borrowingBlocked: boolean;
}

/** Send either fineIds or payAllPending, never both. */
export type CreateFinePaymentRequest =
  | { paymentGateway: PaymentGateway; fineIds: number[] }
  | { paymentGateway: PaymentGateway; payAllPending: true };

/* ---------- Payments ---------- */

export type PaymentGateway = "RAZORPAY" | "STRIPE";
export type PaymentStatus = "PENDING" | "PROCESSING" | "CONFIRMED" | "FAILED" | "CANCELLED" | "EXPIRED";
export type PaymentType = "FINE" | "MEMBERSHIP" | "LOST_BOOK_PENALTY" | "DAMAGED_BOOK_PENALTY" | "REFUND";

export interface PaymentOrder {
  paymentId: number;
  transactionId: string;
  paymentGateway: PaymentGateway;
  paymentStatus: PaymentStatus;
  amount: number;
  currency: string;
  paymentUrl: string;
  gatewayReferenceId: string;
}

export interface PaymentVerifyRequest {
  transactionId: string;
  gatewayPaymentId: string;
  verificationToken: string;
  gatewayReferenceId: string;
}

export interface PaymentVerificationResult {
  verified: boolean;
  gatewayPaymentId: string;
  gatewayReferenceId: string;
  paymentStatus: PaymentStatus;
  amount: number;
  currency: string;
}

export interface Payment {
  id: number;
  userId: number;
  subscriptionId: number | null;
  paymentType: PaymentType;
  paymentGateway: PaymentGateway;
  paymentStatus: PaymentStatus;
  amount: number;
  currency: string;
  transactionId: string;
  gatewayPaymentId: string | null;
  description: string | null;
  failureReason: string | null;
  initiatedPaymentAt: string | null;
  completedPaymentAt: string | null;
}

/* ---------- Subscriptions ---------- */

export interface SubscriptionPlan {
  id: number;
  planCode: string;
  name: string;
  description: string;
  durationDays: number;
  price: number;
  currency: string;
  maxBooksAllowed: number;
  maxDaysPerBook: number;
  displayOrder: number | null;
  active: boolean;
  featured: boolean;
  badgeText: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionPlanRequest {
  planCode: string;
  name: string;
  description: string;
  durationDays: number;
  price: number;
  currency: string;
  maxBooksAllowed: number;
  maxDaysPerBook: number;
  displayOrder: number;
  active: boolean;
  featured: boolean;
  badgeText?: string;
  adminNotes?: string;
}

export interface Subscription {
  id: number;
  userId: number;
  planId: number;
  planName: string;
  planCode: string;
  durationDays: number;
  price: number;
  currency: string;
  paymentStatus: PaymentStatus;
  maxBooksAllowed: number;
  maxDaysPerBook: number;
  active: boolean;
  autoRenew: boolean;
  valid: boolean;
  expired: boolean;
  startTime: string | null;
  endTime: string | null;
  cancelledAt: string | null;
  daysRemaining: number | null;
  cancellationReason: string | null;
  notes: string | null;
  createdAt: string;
}
