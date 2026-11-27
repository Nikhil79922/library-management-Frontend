# Folio: Library Management System frontend

The web frontend for the Library Management System Spring Boot API (`../library-management-system`).
It covers only what the backend implements today:

- **Authentication:** password sign-in, one-time codes by email or phone, Google sign-in, three-step registration (details, email code, phone code), resuming unfinished verification, forgot/reset password, a separate administrator sign-in, sign out, and sign out of all devices.
- **Catalogue:** search across title, author, ISBN and publisher, with filters (genre, language, author, publisher, price, pages, publication date, status), sorting, pagination, grid/list views, ISBN lookup and book detail.
- **Catalogue management** (ADMIN or LIBRARIAN): add, edit, withdraw/restore and permanently delete books, plus CSV/JSON bulk import (up to 20 per request, the backend limit).
- **Genres:** a nested genre tree with search. Staff can create, edit, deactivate/reactivate and permanently delete genres.
- **Overview:** live totals (active titles, copies available, active genres), recently added books and genres by display order.
- **Account:** profile details, emailing yourself a password-reset link, and session management.

Stack: Next.js 16 (App Router, Cache Components, Turbopack), React 19, TypeScript, Tailwind CSS v4, TanStack Query, react-hook-form + zod, Motion, Radix UI primitives, sonner.

## Getting started

```bash
cp .env.example .env.local     # set BACKEND_URL
npm install
npm run dev                    # http://localhost:3000
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, no emit |
| `npm test` | Unit tests (Vitest) |

### Environment

| Variable | Required | Description |
| --- | --- | --- |
| `BACKEND_URL` | Yes (production) | Base URL of the Spring Boot API, e.g. `https://api.example.com`. Server-side only; defaults to `http://localhost:8081`. |

## How it talks to the backend

The browser never calls the API directly. `next.config.ts` rewrites these paths to `BACKEND_URL`:

| Path | Why |
| --- | --- |
| `/api/*` | Every REST call |
| `/oauth2/authorization/*`, `/login/oauth2/*` | Google sign-in redirects and callback |

Two backend behaviours make this proxy necessary:

1. The refresh token is an HttpOnly cookie scoped to `Path=/api/auth`. Through the proxy it becomes a first-party cookie on the frontend's domain, so the browser sends it back.
2. The backend's CORS config combines `allowedOrigin("*")` with `allowCredentials(true)`. Browsers reject that combination for credentialed requests.

**Session model.** The access token lives only in memory. On page load the app calls `POST /api/auth/refresh-token` to restore the session from the cookie. The backend rotates the refresh token on every use, so refreshes are de-duplicated within a tab and serialised across tabs with the Web Locks API. Admins also use `/api/auth/refresh-token` and `/api/auth/logout`: the `/api/admin/auth/*` variants never receive the cookie because of its path.

## Deploying to Vercel

1. Import the project and set `BACKEND_URL` for Production (and Preview if needed).
2. Framework preset: Next.js. No other build settings are needed.
3. Configure the backend for the deployed domain:

```properties
app.frontend.base-url=https://<your-vercel-domain>
app.frontend.password-reset-path=/reset-password
app.security.refresh-cookie-secure=true
# Use X-Forwarded-* from the Vercel proxy for client IPs (rate limiting)
# and for the OAuth redirect URI:
server.forward-headers-strategy=framework
```

4. In Google Cloud Console, add `https://<your-vercel-domain>/login/oauth2/code/google` as an authorised redirect URI.

> With `forward-headers-strategy` enabled, the backend should accept traffic only from the proxy. Otherwise clients could spoof `X-Forwarded-For` to get around IP rate limits.

## Known backend gaps the UI works around

- **No role checks on writes.** Book and genre write endpoints only require a signed-in user. The UI hides management screens from members, but that is not a security boundary: the API should enforce `ADMIN`/`LIBRARIAN`.
- **No "current user" endpoint.** Profile data comes from the auth responses, so the account page can't be edited.
- **No way to resend the registration email code.** A user whose code expires has no way to recover, so the UI tells them to contact an administrator.
- **Password reset fails for anyone not signed in elsewhere.** `PasswordResetService.resetPassword` calls `revokeAllUserTokens`, which throws a 409 ("No active refresh tokens found…") when there are no active sessions, and the whole reset rolls back. The reset page explains this error. The backend should make revocation a no-op when there is nothing to revoke. "Sign out of all devices" returns the same 409, and the UI then signs out locally.
- **A missing refresh cookie returns 500.** `/api/auth/refresh-token` without the cookie gives a 500 instead of a 401, because no handler catches `MissingRequestCookieException`. The frontend only attempts a refresh when a session hint is present.
- **Phone codes aren't sent by SMS.** The backend only logs them on the server (`generateAndLog…`), so phone verification needs SMS delivery before production use.
- **Partial updates can't clear fields.** `PATCH /api/books/{id}` ignores nulls, so optional fields such as publisher and cover URL can be changed but not cleared.
- **The bulk-import error message is wrong.** The limit is 20, but the backend's message says "maximum of 100".
