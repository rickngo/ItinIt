import { useState } from "react";
import type { Draft } from "../../feedback/feedbackDraft";
import { createMemory } from "../../ui/hooks/memory";
import type { CloudTrip } from "@/lib/cloud";
import type { TripsStore } from "../../trips/useTrips";
import { useOverlay } from "./useOverlay";

export function useDialogs(cloudTrip: CloudTrip, historyKey: string, store: TripsStore) {
  const [drafts] = useState(createMemory<Draft>);
  const [sendingFeedback, sendFeedback] = useState(false);
  const [closed, showClosed] = useState<string>();
  const [editingColors, editColors] = useState(false);
  const { overlay, open, deferral } = useOverlay(cloudTrip, historyKey);
  return {
    deferral,
    leave() {
      if (sendingFeedback) return true;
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
      feedback: { drafts, shown: sendingFeedback, show: sendFeedback },
    },
  };
}
