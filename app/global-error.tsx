"use client";
import CrashScreen from "./error";
import { fonts } from "./fonts";
import "./globals.css";

/** Takes the place of the whole page, layout included, when the layout itself crashes. */
export default function LayoutCrashScreen({ error }: { error: unknown }) {
  return (
    <html lang="en" className={fonts}>
      <body>
        <title>ItinIt</title>
        <CrashScreen error={error} />
      </body>
    </html>
  );
}
