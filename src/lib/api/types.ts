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
