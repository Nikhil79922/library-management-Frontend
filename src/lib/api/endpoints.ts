import { api, apiRequest } from "./client";
import type {
  AuthResponse,
  BookLoan,
  BookResponse,
  BookSearchParams,
  CreateBookRequest,
  CreateFinePaymentRequest,
  CreateLoanRequest,
  Fine,
  FineHistory,
  FinePolicy,
  FineStatus,
  FineSummary,
  FoundBookRequest,
  GenreRequest,
  GenreResponse,
  LoanSearchParams,
  LoanStatus,
  LoginRequest,
  MarkLostRequest,
  PageResponse,
  Payment,
  PaymentGateway,
  PaymentOrder,
  PaymentVerificationResult,
  PaymentType,
  PaymentVerifyRequest,
  Refund,
  RefundStatus,
  RegisterPhoneRequest,
  RegisterRequest,
  RegistrationResponse,
  ReturnLoanRequest,
  Subscription,
  SubscriptionPlan,
  SubscriptionPlanRequest,
  UpdateBookRequest,
  UserListItem,
  UserResponse,
} from "./types";

export interface PageQuery {
  page?: number;
  size?: number;
  sort?: string;
}

/** The backend clamps every page to 100 rows (PaginationConfig). */
export const MAX_PAGE_SIZE = 100;

/** Read every page of a listing, for pickers and trees that need the whole set. */
export async function allPages<T>(load: (page: number, size: number) => Promise<PageResponse<T>>): Promise<T[]> {
  const first = await load(0, MAX_PAGE_SIZE);
  const rest = await Promise.all(Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, i) => load(i + 1, MAX_PAGE_SIZE)));
  return [first, ...rest].flatMap((p) => p.content);
}

/* ---------------- /api/auth ---------------- */

export const authApi = {
  signup: (body: RegisterRequest) =>
    api<RegistrationResponse>("/auth/signup", { method: "POST", body, auth: false }),
  resendEmailOtp: (email: string) =>
    apiRequest<null>("/auth/otp/email/resend", { method: "POST", body: { email }, auth: false }),
  /** Sends whichever code (email or phone) is still missing, and says which one that was. */
  resumeRegistration: (body: LoginRequest) =>
    api<RegistrationResponse>("/auth/registration/resume", { method: "POST", body, auth: false }),
  verifyEmailOtp: (email: string, otp: string) =>
    api<RegistrationResponse>("/auth/otp/email/verify", { method: "POST", body: { email, otp }, auth: false }),
  sendPhoneOtp: (email: string) =>
    api<RegistrationResponse>("/auth/otp/phone/send", { method: "POST", body: { email }, auth: false }),
  verifyPhoneOtp: (email: string, otp: string) =>
    api<AuthResponse>("/auth/otp/phone/verify", { method: "POST", body: { email, otp }, auth: false }),
  /** Requires the Google OAuth session cookie set during /oauth2/authorization/google. */
  registerGooglePhone: (body: RegisterPhoneRequest) =>
    api<RegistrationResponse>("/auth/phone/register", { method: "POST", body, auth: true }),

  login: (body: LoginRequest) => api<AuthResponse>("/auth/login", { method: "POST", body, auth: false }),
  adminLogin: (body: LoginRequest) => api<AuthResponse>("/admin/auth/login", { method: "POST", body, auth: false }),

  sendEmailLoginOtp: (email: string) =>
    apiRequest<null>("/auth/otp/login/email/send", { method: "POST", body: { email }, auth: false }),
  verifyEmailLoginOtp: (email: string, otp: string) =>
    api<AuthResponse>("/auth/otp/login/email/verify", { method: "POST", body: { email, otp }, auth: false }),
  sendPhoneLoginOtp: (countryCode: string, phoneNumber: string) =>
    apiRequest<null>("/auth/otp/login/phone/send", { method: "POST", body: { countryCode, phoneNumber }, auth: false }),
  verifyPhoneLoginOtp: (countryCode: string, phoneNumber: string, otp: string) =>
    api<AuthResponse>("/auth/otp/login/phone/verify", {
      method: "POST",
      body: { countryCode, phoneNumber, otp },
      auth: false,
    }),

  forgotPassword: (email: string) =>
    apiRequest<null>("/auth/forgot-password", { method: "POST", body: { email }, auth: false }),
  resetPassword: (token: string, newPassword: string) =>
    apiRequest<null>("/auth/reset-password", { method: "POST", body: { token, newPassword }, auth: false }),

  /**
   * The refresh cookie is scoped to `/api/auth`, so the user endpoint is used for
   * admins too: `/api/admin/auth/logout` would never receive the cookie.
   */
  logout: () => apiRequest<null>("/auth/logout", { method: "POST", auth: false }),
  profile: () => api<UserResponse>("/auth/profile"),
  logoutAll: () => api<number>("/auth/logout-all", { method: "POST" }),
};

/* ---------------- /api/books ---------------- */

export const booksApi = {
  search: (params: BookSearchParams, signal?: AbortSignal) =>
    api<PageResponse<BookResponse>>("/books/search", { query: { ...params }, signal }),
  byId: (id: number) => api<BookResponse>(`/books/${id}`),
  byIsbn: (isbn: string) => api<BookResponse>(`/books/isbn/${encodeURIComponent(isbn)}`),
  countActive: () => api<number>("/books/count/active"),
  countAvailable: () => api<number>("/books/count/available"),
  create: (body: CreateBookRequest) => api<BookResponse>("/admin/books", { method: "POST", body }),
  createBulk: (body: CreateBookRequest[]) => api<BookResponse[]>("/admin/books/bulk", { method: "POST", body }),
  update: (id: number, body: UpdateBookRequest) => api<BookResponse>(`/admin/books/${id}`, { method: "PATCH", body }),
  deactivate: (id: number) => apiRequest<null>(`/admin/books/${id}`, { method: "DELETE" }),
  hardDelete: (id: number) => apiRequest<null>(`/admin/books/${id}/hard`, { method: "DELETE" }),
};

/** Backend caps bulk create at 20 books per request (@Size(max = 20)). */
export const BULK_LIMIT = 20;

/* ---------------- /api/genres ---------------- */

export const genresApi = {
  all: (q: PageQuery = {}) => api<PageResponse<GenreResponse>>("/genres", { query: { ...q } }),
  active: (q: PageQuery = {}) => api<PageResponse<GenreResponse>>("/genres/active", { query: { ...q } }),
  topOrder: (q: PageQuery = {}) => api<PageResponse<GenreResponse>>("/genres/top-order", { query: { ...q } }),
  search: (searchTerm: string, q: PageQuery = {}) =>
    api<PageResponse<GenreResponse>>("/genres/search", { query: { searchTerm, ...q } }),
  byId: (id: number) => api<GenreResponse>(`/genres/${id}`),
  countActive: () => api<number>("/genres/count/active"),
  create: (body: GenreRequest) => api<GenreResponse>("/admin/genres", { method: "POST", body }),
  update: (id: number, body: GenreRequest) => api<GenreResponse>(`/admin/genres/${id}`, { method: "PUT", body }),
  deactivate: (id: number) => apiRequest<null>(`/admin/genres/${id}`, { method: "DELETE" }),
  hardDelete: (id: number) => apiRequest<null>(`/admin/genres/${id}/hard`, { method: "DELETE" }),
};

/* ---------------- Loans ---------------- */

export const loansApi = {
  mine: (status: LoanStatus | undefined, q: PageQuery = {}) =>
    api<PageResponse<BookLoan>>("/book-loans/me", { query: { status, ...q } }),
  checkOut: (body: CreateLoanRequest) => api<BookLoan>("/book-loans", { method: "POST", body }),
  renew: (id: number) => api<BookLoan>(`/book-loans/${id}/renew`, { method: "PATCH" }),

  search: (params: LoanSearchParams, q: PageQuery = {}) =>
    api<PageResponse<BookLoan>>("/admin/book-loans/search", { query: { ...params, ...q } }),
  overdue: (q: PageQuery = {}) => api<PageResponse<BookLoan>>("/admin/book-loans/overdue", { query: { ...q } }),
  forUser: (userId: number, status: LoanStatus | undefined, q: PageQuery = {}) =>
    api<PageResponse<BookLoan>>(`/admin/book-loans/users/${userId}`, { query: { status, ...q } }),
  checkOutFor: (userId: number, body: CreateLoanRequest) =>
    api<BookLoan>(`/admin/book-loans/users/${userId}`, { method: "POST", body }),
  checkIn: (id: number, body: ReturnLoanRequest) => api<BookLoan>(`/admin/book-loans/${id}/return`, { method: "PATCH", body }),
  markLost: (id: number, body: MarkLostRequest) => api<BookLoan>(`/admin/book-loans/${id}/lost`, { method: "PATCH", body }),
  markFound: (id: number, body: FoundBookRequest) => api<BookLoan>(`/admin/book-loans/${id}/found`, { method: "PATCH", body }),
};

/* ---------------- Fines ---------------- */

export const finesApi = {
  mine: (status: FineStatus | undefined, q: PageQuery = {}) => api<PageResponse<Fine>>("/fines/me", { query: { status, ...q } }),
  mySummary: () => api<FineSummary>("/fines/me/summary"),
  myHistory: (id: number) => api<FineHistory>(`/fines/${id}/history`),
  policy: () => api<FinePolicy>("/fines/policy"),
  pay: (body: CreateFinePaymentRequest) => api<PaymentOrder>("/fines/pay", { method: "POST", body }),

  all: (status: FineStatus | undefined, q: PageQuery = {}) => api<PageResponse<Fine>>("/admin/fines", { query: { status, ...q } }),
  forUser: (userId: number, status: FineStatus | undefined, q: PageQuery = {}) =>
    api<PageResponse<Fine>>(`/admin/fines/users/${userId}`, { query: { status, ...q } }),
  userSummary: (userId: number) => api<FineSummary>(`/admin/fines/users/${userId}/summary`),
  forLoan: (loanId: number) => api<Fine[]>(`/admin/fines/loans/${loanId}`),
  history: (id: number) => api<FineHistory>(`/admin/fines/${id}/history`),
  /** Money taken at the desk. The fine is settled once nothing is owed. */
  takePayment: (id: number, amount: number) => api<Fine>(`/admin/fines/${id}/pay`, { method: "PATCH", body: { amount } }),
  waive: (id: number, reason: string) => api<Fine>(`/admin/fines/${id}/waive`, { method: "PATCH", body: { reason } }),
  refund: (id: number, amount: number, reason: string) =>
    api<Fine>(`/admin/fines/${id}/refund`, { method: "POST", body: { amount, reason } }),
};

/* ---------------- Plans, subscriptions, payments ---------------- */

export const plansApi = {
  /** Public: no sign-in needed. */
  available: () =>
    api<PageResponse<SubscriptionPlan>>("/subscription-plans", {
      query: { page: 0, size: MAX_PAGE_SIZE, sort: "displayOrder,asc" },
      auth: false,
    }),
  all: (q: PageQuery = {}) => api<PageResponse<SubscriptionPlan>>("/admin/subscription-plans", { query: { ...q } }),
  create: (body: SubscriptionPlanRequest) => api<SubscriptionPlan>("/admin/subscription-plans", { method: "POST", body }),
  update: (id: number, body: SubscriptionPlanRequest) =>
    api<SubscriptionPlan>(`/admin/subscription-plans/${id}`, { method: "PUT", body }),
  remove: (id: number) => apiRequest<null>(`/admin/subscription-plans/${id}`, { method: "DELETE" }),
};

export const subscriptionsApi = {
  /** 404 when the member has no active subscription. */
  mine: () => api<Subscription>("/subscriptions/me"),
  subscribe: (planId: number) => api<Subscription>("/subscriptions", { method: "POST", body: { planId } }),
  cancel: (id: number, reason: string) => api<Subscription>(`/subscriptions/${id}/cancel`, { method: "POST", query: { reason } }),

  all: (q: PageQuery = {}) => api<PageResponse<Subscription>>("/admin/subscriptions", { query: { ...q } }),
  forUser: (userId: number) => api<Subscription>(`/admin/subscriptions/user/${userId}`),
};

export const paymentsApi = {
  forSubscription: (subscriptionId: number, paymentGateway: PaymentGateway) =>
    api<PaymentOrder>(`/payments/create/${subscriptionId}`, {
      method: "POST",
      body: { paymentType: "MEMBERSHIP", paymentGateway },
    }),
  verify: (body: PaymentVerifyRequest) => api<PaymentVerificationResult>("/payments/verify", { method: "POST", body }),
  all: (paymentType: PaymentType | undefined, q: PageQuery = {}) =>
    api<PageResponse<Payment>>("/admin/payments", { query: { paymentType, ...q } }),
  refunds: (status: RefundStatus | undefined, q: PageQuery = {}) =>
    api<PageResponse<Refund>>("/admin/payments/refunds", { query: { status, ...q } }),
  retryRefund: (id: number) => api<Refund>(`/admin/payments/refunds/${id}/retry`, { method: "PATCH" }),
  /** The money went back some other way. Only for a refund that failed. */
  completeRefund: (id: number) => api<Refund>(`/admin/payments/refunds/${id}/complete`, { method: "PATCH" }),
};

/* ---------------- Users (admin) ---------------- */

export const usersApi = {
  list: (q: PageQuery = {}) => api<PageResponse<UserListItem>>("/admin/users/lists", { query: { ...q } }),
  profile: (id: number) => api<UserResponse>(`/admin/users/profile/${id}`),
  disable: (id: number) => apiRequest<null>(`/admin/users/${id}/disable`, { method: "PATCH" }),
  enable: (id: number) => apiRequest<null>(`/admin/users/${id}/enable`, { method: "PATCH" }),
};
