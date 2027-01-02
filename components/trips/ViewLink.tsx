"use client";

import { useEffect } from "react";
import { keepViewCopy } from "@/lib/viewCopy";
import { usePreload } from "../ui/hooks/usePreload";
import { keepOfflineShell } from "./offlineShell";
import SharedAgenda from "./SharedAgenda";

function useKeptCopy(token: string, itinerary: unknown) {
  useEffect(() => {
    keepViewCopy({ token, itinerary });
  }, [token, itinerary]);
}

export function ViewLink({ token, itinerary }: { token: string; itinerary: unknown }) {
  useKeptCopy(token, itinerary);
  usePreload(keepOfflineShell);
  return <SharedAgenda itinerary={itinerary} />;
}
