import type { Metadata } from "next";
import { connection } from "next/server";
import { Hints } from "@/components/ui/windows/Hints";
import { TapsBesideMenus } from "@/components/ui/windows/TapsBesideMenus";
import { fonts } from "./fonts";
import "./globals.css";

const description = "Plan your days, stays and travel ideas together.";

export const metadata: Metadata = {
  title: "ItinIt · Trip planner",
  description,
  // Shown wherever a link is sent, so it says nothing about the trip.
  openGraph: { title: "ItinIt", description, siteName: "ItinIt", type: "website" },
  twitter: { card: "summary_large_image" },
};
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Each visit gets its own nonce (proxy.ts), so no page can be made in advance.
  await connection();
  return (
    <html lang="en" className={fonts}>
      <body>
        {children}
        <Hints />
        <TapsBesideMenus />
      </body>
    </html>
  );
}
