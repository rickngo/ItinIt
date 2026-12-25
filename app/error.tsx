"use client";
import { Unavailable } from "@/components/trips/Welcome";

// A reload also recovers a page left open across a release, when its old files are gone.
export default function CrashScreen(_: { error: unknown }) {
  return (
    <Unavailable
      title="Something went wrong"
      message="Your saved plans are safe."
      retry={() => window.location.reload()}
    />
  );
}
