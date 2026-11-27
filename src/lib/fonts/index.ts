import { Hanken_Grotesk } from "next/font/google";
import localFont from "next/font/local";

/*
 * Fonts, loaded once in the root layout.
 *
 * Hanken Grotesk (body/UI) comes from next/font/google: one variable file covers every weight
 * we use, and only its latin subset (35 kB) is preloaded.
 *
 * Newsreader (display) is self-hosted from Google Fonts subsets that keep the optical-size axis
 * (`.font-display` sets font-optical-sizing: auto) but pin the weight to 400, the only weight
 * the UI sets in the display face. Rendering is identical to the full variable font at 400, at a
 * fraction of the size:
 *
 *   next/font/google, opsz + wght 200..800, normal + italic: 132 kB + 147 kB, both preloaded
 *   these files, opsz + wght 400:                            57 kB preloaded; italic (63 kB) on demand
 *
 * Italic is only used on generated covers and the auth aside, so it is never preloaded; the
 * browser fetches it when italic text renders. latin-ext is split out the same way (on demand)
 * so names with diacritics still render in Newsreader. All faces declare the same family name,
 * so the browser treats them as one family.
 *
 * If a heavier display weight is ever needed, add a file for it (or switch back to the
 * variable-weight font) rather than relying on synthesized bold.
 */

export const hanken = Hanken_Grotesk({
  subsets: ["latin"],
  variable: "--font-hanken",
  display: "swap",
});

// next/font requires every loader argument to be an inline literal, hence the repetition.

/**
 * Roman, latin: the only display file on the critical path (headlines are often the LCP).
 * Keep this binding named `newsreader`: Turbopack writes the binding name into
 * `--font-newsreader` ("newsreader", "newsreader Fallback"), and CSS family names match
 * case-insensitively, which is what ties it to the "Newsreader" faces declared below.
 * The theme (`--font-serif`) appends the generic serif fallbacks.
 */
export const newsreader = localFont({
  src: "./newsreader-roman-latin.woff2",
  weight: "400",
  style: "normal",
  display: "swap",
  preload: true,
  variable: "--font-newsreader",
  adjustFontFallback: "Times New Roman",
  declarations: [
    { prop: "font-family", value: "Newsreader" },
    { prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
});

const newsreaderRomanExt = localFont({
  src: "./newsreader-roman-latin-ext.woff2",
  weight: "400",
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--font-newsreader-roman-ext",
  declarations: [
    { prop: "font-family", value: "Newsreader" },
    { prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" },
  ],
});

const newsreaderItalic = localFont({
  src: "./newsreader-italic-latin.woff2",
  weight: "400",
  style: "italic",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--font-newsreader-italic",
  declarations: [
    { prop: "font-family", value: "Newsreader" },
    { prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
  ],
});

const newsreaderItalicExt = localFont({
  src: "./newsreader-italic-latin-ext.woff2",
  weight: "400",
  style: "italic",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--font-newsreader-italic-ext",
  declarations: [
    { prop: "font-family", value: "Newsreader" },
    { prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" },
  ],
});

/**
 * Class names for <html>. Every face's class is applied so each @font-face rule is guaranteed
 * to ship; only `--font-newsreader` and `--font-hanken` are read by the theme.
 */
export const fontVariables = [
  hanken.variable,
  newsreader.variable,
  newsreaderRomanExt.variable,
  newsreaderItalic.variable,
  newsreaderItalicExt.variable,
].join(" ");
