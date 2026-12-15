"use client";

import { useEffect, useSyncExternalStore } from "react";
import { reportError } from "@/lib/monitoring";

/**
 * Last-resort boundary for errors in the root layout. It replaces the whole
 * document, so it can't rely on globals.css, fonts or providers: styles are inline
 * and the saved theme is read directly.
 */

const CSS = `
:root{color-scheme:light;--paper:#f3f5f2;--surface:#ffffff;--ink:#15201b;--muted:#5b6862;--rule:#c5cfc8;--accent:#0f5a44;--accent-hover:#0b4836;--on-accent:#ffffff;--danger:#b42318;--danger-soft:#fdeeec}
:root[data-theme=dark]{color-scheme:dark;--paper:#0e1512;--surface:#141d19;--ink:#e7eeea;--muted:#8b9a92;--rule:#33423b;--accent:#5cc49b;--accent-hover:#80d4b2;--on-accent:#0b1310;--danger:#f8958a;--danger-soft:#2c1513}
*{box-sizing:border-box}
body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:24px;background:var(--paper);color:var(--ink);font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;line-height:1.5;-webkit-font-smoothing:antialiased}
main{width:100%;max-width:30rem;text-align:center;background:var(--surface);border:1px solid var(--rule);border-radius:12px;padding:40px 28px;box-shadow:0 1px 2px rgba(21,32,27,.06)}
.icon{display:inline-flex;align-items:center;justify-content:center;width:48px;height:48px;border-radius:999px;background:var(--danger-soft);color:var(--danger);font-weight:700;font-size:1.25rem}
h1{font-family:Literata,Georgia,"Times New Roman",serif;font-weight:600;font-size:1.625rem;line-height:1.25;letter-spacing:-.01em;margin:20px 0 0}
p{color:var(--muted);font-size:.9375rem;margin:8px 0 0}
.actions{margin-top:28px;display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
.btn{display:inline-flex;align-items:center;height:40px;padding:0 18px;border-radius:8px;font:inherit;font-size:.875rem;font-weight:500;cursor:pointer;text-decoration:none;border:1px solid var(--rule)}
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
    const t = localStorage.getItem("Folio-theme");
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
        <title>Something went wrong | Folio</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
      </head>
      <body>
        <main role="alert">
          <span className="icon" aria-hidden="true">
            !
          </span>
          <h1>Folio couldn&rsquo;t load</h1>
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
