import type { Metadata } from "next";
import { connection } from "next/server";
import { Hints } from "@/components/ui/windows/Hints";
import { TapsBesideMenus } from "@/components/ui/windows/TapsBesideMenus";
import { fonts } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "ItinIt · Trip planner",
  description: "Plan your days, stays and travel ideas together.",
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
