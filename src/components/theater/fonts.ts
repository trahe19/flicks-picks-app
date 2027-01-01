import { Fraunces, Bebas_Neue, Inter_Tight } from "next/font/google";

/**
 * Test look ("theater"): an editorial serif for headlines, a condensed marquee face for labels
 * and numbers, and a plain, tight sans for reading. Scoped to the pages that opt in.
 */
export const theaterSerif = Fraunces({
  subsets: ["latin"],
  display: "swap",
  axes: ["opsz", "SOFT"],
  variable: "--font-theater-serif",
});

export const theaterMarquee = Bebas_Neue({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
  variable: "--font-theater-marquee",
});

export const theaterSans = Inter_Tight({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-theater-sans",
});

export const theaterFontVars = `${theaterSerif.variable} ${theaterMarquee.variable} ${theaterSans.variable}`;
