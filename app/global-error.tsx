"use client";
import CrashScreen from "./error";
import { fonts } from "./fonts";
import "./globals.css";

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
