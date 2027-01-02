"use client";

import { OfflineViewLink } from "@/components/trips/OfflineViewLink";
import { useOnDevice } from "@/components/ui/hooks/useOnDevice";

export default function UnreachableItinerary() {
  return useOnDevice() && <OfflineViewLink />;
}
