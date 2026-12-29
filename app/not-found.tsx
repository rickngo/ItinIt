import Link from "next/link";
import { Welcome } from "@/components/trips/WelcomePage";

export const metadata = { title: "Page not found · ItinIt" };

export default function MissingPage() {
  return (
    <Welcome>
      <h1>This page doesn’t exist</h1>
      <Link className="primary" href="/">
        Open my trips
      </Link>
    </Welcome>
  );
}
