# Donrifa: library frontend

The web frontend for the Library Management System Spring Boot API (`../library-management-system`).
It covers only what the backend implements:

**Members**

- **Accounts:** password, email-code, phone-code and Google sign-in; three-step registration with code resend; picking up an unfinished registration straight from sign-in; forgot/reset password; sign out everywhere.
- **Catalogue and genres:** search, filters, sorting, ISBN lookup, nested genres.
- **Borrowing:** borrow for 5 to 50 days, see due dates, renew (twice, 7 days each).
- **Fines:** what's owed and why, paid online by Razorpay or Stripe.
- **Membership:** plans, subscribing and paying, days remaining, cancelling.

**Administrators** (`ADMIN` only: the API rejects everyone else)

- **The desk:** members (view, enable, disable, check out on their behalf), loans (check in, damaged, lost, overdue), fines (mark paid, waive), plans, subscriptions, payments.
- **Catalogue tools:** add, edit, withdraw, delete, bulk import (20 per request), genre management.

Stack: Next.js 16 (App Router, Cache Components, Turbopack), React 19, TypeScript, Tailwind CSS v4, TanStack Query, react-hook-form + zod, Motion, GSAP ScrollTrigger and Lenis (landing scroll and smooth scrolling), Radix UI primitives, sonner.

## Getting started

```bash
cp env.example .env.local     # set BACKEND_URL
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

This makes the refresh token a first-party cookie: the backend scopes it HttpOnly to `Path=/api/auth`, and through the proxy it belongs to the frontend's own domain. The proxy forwards the browser's `Origin`, and the backend accepts only `app.frontend.base-url`, so that property must equal this site's URL exactly or every POST is refused with 403.

**Session model.** The access token lives only in memory. On page load the app calls `POST /api/auth/refresh-token` to restore the session from the cookie. The backend rotates the refresh token on every use, so refreshes are de-duplicated within a tab and serialised across tabs with the Web Locks API. Admins also use `/api/auth/refresh-token` and `/api/auth/logout`: the `/api/admin/auth/*` variants never receive the cookie because of its path.

## Deploying to Vercel

1. Import the project and set `BACKEND_URL` for Production (and Preview if needed).
2. Framework preset: Next.js. No other build settings are needed.
3. Configure the backend for the deployed domain:

```properties
# Must match the site exactly: used for CORS, OAuth, payment returns and email links
app.frontend.base-url=https://<your-vercel-domain>
app.frontend.password-reset-path=/reset-password
app.security.refresh-cookie-secure=true
# Use X-Forwarded-* from the Vercel proxy for client IPs (rate limiting)
# and for the OAuth redirect URI:
server.forward-headers-strategy=framework
```

4. In Google Cloud Console, add `https://<your-vercel-domain>/login/oauth2/code/google` as an authorised redirect URI.

> With `forward-headers-strategy` enabled, the backend should accept traffic only from the proxy. Otherwise clients could spoof `X-Forwarded-For` to get around IP rate limits.

### Payments

The gateways send people back to pages this app provides:

| Gateway | Returns to | What happens |
| --- | --- | --- |
| Razorpay | `/payment/callback` | Verified straight away with `POST /api/payments/verify` |
| Stripe | `/payment-success/{paymentId}` | Waits for the webhook. `verify` needs a PaymentIntent ID, which Stripe's redirect doesn't include |
| Either, cancelled | `/payment/cancel` | Nothing is charged |

Stripe therefore needs its webhook pointed at `/api/payments/webhook/stripe` before it can confirm anything.

## Backend notes

Things the UI works around, worth fixing in the API:

- **Late payments can be taken but not credited.** Unpaid orders are cancelled after 30 minutes, but the Razorpay link is created without an expiry. If someone pays it later, the webhook finds a cancelled payment and ignores it.
- **Unpaid subscriptions can't be listed.** `GET /api/subscriptions/me` returns only active ones, but a pending one blocks subscribing again (403). The app remembers it in the browser for 30 minutes; on another device the member has to wait.
- **A subscription whose payment link fails to create stays pending.** The stale-payment job only cancels subscriptions that have a payment, so this one never clears.
- **Loan search ignores `search` and the date filters.** `BookLoanSpecifications` only applies user, book, status, type and overdue, so the UI offers only what works.
- **Loans carry IDs only.** Book and member names take extra requests.
- **`maxDaysPerBook` isn't enforced** at checkout; the UI caps the member's choice at their plan's limit.
- **A missing refresh cookie returns 500** rather than 401.
- **Phone codes are only logged**, not sent by SMS.
- **`PATCH` on books ignores nulls**, so optional fields can be changed but not cleared.
