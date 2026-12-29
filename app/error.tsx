"use client";
import { useProblem } from "@/components/ui/hooks/useProblem";
import { Unavailable } from "@/components/trips/WelcomePage";

// A reload also recovers a page left open across a release, when its old files are gone.
export default function CrashScreen({ error }: { error: unknown }) {
  useProblem("The page", error);
  return (
    <Unavailable
      title="Something went wrong"
      message="A change you just made may not be saved."
      retry={() => window.location.reload()}
    />
  );
}
