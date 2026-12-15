import { Inter, Literata } from "next/font/google";

/*
 * Inter sets the interface: controls, tables, forms and figures. One variable file covers every weight,
 * and its tabular figures keep columns of numbers lined up.
 */
export const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

/*
 * Literata, a serif drawn for reading books, sets the members' side: page titles, book titles, the library
 * card and longer reading text. The staff console keeps Inter for headings too (see .calm in globals.css).
 */
export const literata = Literata({
  subsets: ["latin"],
  variable: "--font-literata",
  display: "swap",
  axes: ["opsz"],
});

export const fontVariables = `${inter.variable} ${literata.variable}`;
