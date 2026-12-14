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
  // Light is the house theme whatever the device prefers; ThemeToggle keeps this in step.
  themeColor: "#f6f7f9",
  // Android: the keyboard shrinks the page instead of covering it, so bottom sheets stay in view.
  interactiveWidget: "resizes-content",
};

/**
 * Runs before paint. Light is the house theme; a visitor's own choice wins. Also marks repeat visits
 * so the landing intro plays once per browser session and never flashes.
 */
const bootScript = `(function(){var c=document.documentElement.classList;try{if(localStorage.getItem('donrifa-theme')==='dark'){c.add('dark');var m=document.querySelector('meta[name=theme-color]');if(m)m.content='#0c0e12';}if(sessionStorage.getItem('donrifa-intro'))c.add('intro-seen');}catch(e){c.add('intro-seen');}})();`;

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
