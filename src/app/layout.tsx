import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/providers";
import { fontVariables } from "@/lib/fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Donrifa: the library, by membership",
    template: "%s | Donrifa",
  },
  description: "Join a plan, borrow from the catalogue, and keep your loans, renewals and fines in one place.",
  applicationName: "Donrifa",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f3ef" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a09" },
  ],
};

/**
 * Runs before paint. Dark is the house theme; a visitor's own choice wins. Also marks repeat visits
 * so the landing intro plays once per browser session and never flashes.
 */
const bootScript = `(function(){var c=document.documentElement.classList;try{if(localStorage.getItem('donrifa-theme')!=='light')c.add('dark');if(sessionStorage.getItem('donrifa-intro'))c.add('intro-seen');}catch(e){c.add('dark','intro-seen');}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning className={fontVariables}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body className="min-h-dvh">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
