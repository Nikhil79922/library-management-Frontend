"use client";

import { useEffect, useSyncExternalStore } from "react";
import { reportError } from "@/lib/monitoring";

/**
 * Last-resort boundary for errors in the root layout. It replaces the whole
 * document, so it can't rely on globals.css, fonts or providers: styles are inline
 * and the saved theme is read directly.
 */

const CSS = `
:root{color-scheme:light;--paper:#f2f4f1;--surface:#fbfcfa;--ink:#16231e;--muted:#5c6a64;--rule:#b7c3bc;--green:#1f4d3a;--on-green:#f2f6f3}
@media (prefers-color-scheme: dark){:root:not([data-theme=light]){color-scheme:dark;--paper:#0f1714;--surface:#15201b;--ink:#e4ebe7;--muted:#8d9b95;--rule:#34443c;--green:#86c6a5;--on-green:#0d1a14}}
:root[data-theme=dark]{color-scheme:dark;--paper:#0f1714;--surface:#15201b;--ink:#e4ebe7;--muted:#8d9b95;--rule:#34443c;--green:#86c6a5;--on-green:#0d1a14}
*{box-sizing:border-box}
body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:24px;background:var(--paper);color:var(--ink);font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;line-height:1.5}
main{max-width:30rem;text-align:center}
h1{font-family:Georgia,"Times New Roman",serif;font-weight:400;font-size:2.25rem;line-height:1.1;margin:0}
p{color:var(--muted);margin:12px 0 0}
.actions{margin-top:32px;display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
.btn{display:inline-flex;align-items:center;height:40px;padding:0 16px;border-radius:6px;font:inherit;font-size:.875rem;font-weight:500;cursor:pointer;text-decoration:none;border:1px solid var(--rule)}
.primary{background:var(--green);color:var(--on-green);border-color:transparent}
.secondary{background:var(--surface);color:var(--ink)}
.ref{margin-top:24px;font-size:.75rem}
`;

function subscribe() {
  return () => {};
}

function savedTheme(): "light" | "dark" | undefined {
  try {
    const t = localStorage.getItem("folio-theme");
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
