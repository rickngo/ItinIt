import localFont from "next/font/local";

const sans = localFont({
  src: "./fonts/dm-sans.woff2",
  weight: "100 900",
  variable: "--dm-sans",
});
const fraunces = localFont({
  src: [
    { path: "./fonts/fraunces.woff2", weight: "100 900", style: "normal" },
    {
      path: "./fonts/fraunces-italic.woff2",
      weight: "100 900",
      style: "italic",
    },
  ],
  variable: "--fraunces",
});
const newsreader = localFont({
  src: [
    { path: "./fonts/newsreader.woff2", weight: "200 800", style: "normal" },
    {
      path: "./fonts/newsreader-italic.woff2",
      weight: "200 800",
      style: "italic",
    },
  ],
  variable: "--newsreader",
  preload: false,
});
const lexend = localFont({
  src: "./fonts/lexend.woff2",
  weight: "100 900",
  variable: "--lexend",
  preload: false,
});

export const fonts = [sans, fraunces, newsreader, lexend].map((font) => font.variable).join(" ");
