import { useState } from "react";
import type { Draft } from "../../feedback/feedbackDraft";
import { createMemory } from "../../ui/hooks/memory";
import type { CloudTrip } from "@/lib/cloud";
import type { TripsStore } from "../../trips/useTrips";
import { useOverlay } from "./useOverlay";

/** What lies over the planner: a window, the colors, or a trip that was closed to the traveler. */
export function useDialogs(cloudTrip: CloudTrip, historyKey: string, store: TripsStore) {
  const [feedback] = useState(createMemory<Draft>);
  const [closed, showClosed] = useState<string>();
  const [editingColors, editColors] = useState(false);
  const { overlay, open, deferral } = useOverlay(cloudTrip, historyKey);
  return {
    deferral,
    /** Closes what can be lost without asking. Answers whether anything was open. */
    leave() {
      if (!overlay && !editingColors) return false;
      if (overlay && ["trips", "legend", "share"].includes(overlay.kind) && !editingColors) open(null);
      return true;
    },
    dialogs: {
      overlay,
      open,
      closed: store.closed.find((trip) => trip.id === closed),
      showClosed,
      editingColors,
      editColors,
      feedback,
    },
  };
}
