import { api, apiRequest } from "./client";
import type {
  AuthResponse,
  BookResponse,
  BookSearchParams,
  CreateBookRequest,
  GenreRequest,
  GenreResponse,
  LoginRequest,
  PageResponse,
  RegisterPhoneRequest,
  RegisterRequest,
  RegistrationResponse,
  UpdateBookRequest,
} from "./types";

/* ---------------- /api/auth ---------------- */

export const authApi = {
  signup: (body: RegisterRequest) =>
    api<RegistrationResponse>("/auth/signup", { method: "POST", body, auth: false }),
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

interface PageQuery {
  page?: number;
  size?: number;
  sort?: string;
}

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
