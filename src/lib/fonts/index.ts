import { Inter } from "next/font/google";

/*
 * Inter sets everything: headings, tables, forms and figures. One variable file covers every weight,
 * and its tabular figures keep columns of numbers lined up.
 */
export const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const fontVariables = inter.variable;
