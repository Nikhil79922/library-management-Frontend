import { Cormorant, Jost } from "next/font/google";

/*
 * Cormorant sets every headline, book title and figure: a thin, high-contrast display serif that
 * reads like engraved lettering at large sizes. Jost is the working face for interface text,
 * tables and forms. Both are variable, so one file covers each face's whole weight range.
 */
export const cormorant = Cormorant({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
  display: "swap",
});

export const jost = Jost({
  subsets: ["latin"],
  variable: "--font-jost",
  display: "swap",
});

export const fontVariables = `${cormorant.variable} ${jost.variable}`;
