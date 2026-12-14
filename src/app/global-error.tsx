"use client";

import { useEffect, useSyncExternalStore } from "react";
import { reportError } from "@/lib/monitoring";

/**
 * Last-resort boundary for errors in the root layout. It replaces the whole
 * document, so it can't rely on globals.css, fonts or providers: styles are inline
 * and the saved theme is read directly.
 */

const CSS = `
:root{color-scheme:light;--paper:#f6f7f9;--surface:#ffffff;--ink:#101828;--muted:#667085;--rule:#d0d5dd;--accent:#2459d8;--accent-hover:#1c48b4;--on-accent:#ffffff;--danger:#b42318;--danger-soft:#fef3f2}
:root[data-theme=dark]{color-scheme:dark;--paper:#0c0e12;--surface:#13161c;--ink:#eceef2;--muted:#8d95a3;--rule:#323947;--accent:#7ea2ff;--accent-hover:#a1bcff;--on-accent:#0c0e12;--danger:#f8958a;--danger-soft:#2c1513}
*{box-sizing:border-box}
body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:24px;background:var(--paper);color:var(--ink);font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;line-height:1.5;-webkit-font-smoothing:antialiased}
main{width:100%;max-width:30rem;text-align:center;background:var(--surface);border:1px solid var(--rule);border-radius:8px;padding:40px 28px;box-shadow:0 1px 2px rgba(16,24,40,.05)}
.icon{display:inline-flex;align-items:center;justify-content:center;width:48px;height:48px;border-radius:999px;background:var(--danger-soft);color:var(--danger);font-weight:700;font-size:1.25rem}
h1{font-weight:600;font-size:1.5rem;line-height:1.25;letter-spacing:-.02em;margin:20px 0 0}
p{color:var(--muted);font-size:.9375rem;margin:8px 0 0}
.actions{margin-top:28px;display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
.btn{display:inline-flex;align-items:center;height:36px;padding:0 16px;border-radius:6px;font:inherit;font-size:.875rem;font-weight:500;cursor:pointer;text-decoration:none;border:1px solid var(--rule)}
.primary{background:var(--accent);color:var(--on-accent);border-color:transparent}
.primary:hover{background:var(--accent-hover)}
.secondary{background:var(--surface);color:var(--ink)}
.ref{margin-top:24px;font-size:.75rem;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
`;

function subscribe() {
  return () => {};
}

function savedTheme(): "light" | "dark" | undefined {
  try {
    const t = localStorage.getItem("donrifa-theme");
    return t === "dark" || t === "light" ? t : undefined;
  } catch {
    return undefined;
  }
}

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const theme = useSyncExternalStore(subscribe, savedTheme, () => undefined);

  useEffect(() => {
    reportError(error, { source: "global-error" });
  }, [error]);

  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;

  return (
    <html lang="en" data-theme={theme}>
      <head>
        <title>Something went wrong | Donrifa</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
      </head>
      <body>
        <main role="alert">
          <span className="icon" aria-hidden="true">
            !
          </span>
          <h1>Donrifa couldn&rsquo;t load</h1>
          <p>Something unexpected went wrong. Try again in a moment. If it keeps happening, reload the page.</p>
          <div className="actions">
            <button type="button" className="btn primary" onClick={() => retry()}>
              Try again
            </button>
            {/* A full page load on purpose: the app shell itself failed. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a className="btn secondary" href="/">
              Go to the front desk
            </a>
          </div>
          {digest && <p className="ref">Reference: {digest}</p>}
        </main>
      </body>
    </html>
  );
}
