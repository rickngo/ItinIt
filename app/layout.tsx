import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ItinIt · Trip planner",
  description: "Plan your days, stays and travel ideas together.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
