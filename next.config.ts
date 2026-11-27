import type { NextConfig } from "next";

/**
 * The browser never talks to the Spring Boot API directly.
 *
 * Every `/api/*` request (plus the Google OAuth endpoints) is proxied through
 * this Next.js app so that:
 *  - the HttpOnly `refreshToken` cookie (scoped by the backend to `/api/auth`)
 *    is first-party to the frontend origin and is actually sent back;
 *  - the backend's CORS policy (`*` origin + credentials, which browsers reject)
 *    never comes into play.
 */
const backendUrl = (process.env.BACKEND_URL ?? "http://localhost:8081").replace(/\/+$/, "");

if (!process.env.BACKEND_URL && process.env.NODE_ENV === "production") {
  console.warn(
    "[config] BACKEND_URL is not set. API requests will be proxied to http://localhost:8081.",
  );
}

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  reactStrictMode: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${backendUrl}/api/:path*` },
      { source: "/oauth2/authorization/:path*", destination: `${backendUrl}/oauth2/authorization/:path*` },
      { source: "/login/oauth2/:path*", destination: `${backendUrl}/login/oauth2/:path*` },
    ];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
