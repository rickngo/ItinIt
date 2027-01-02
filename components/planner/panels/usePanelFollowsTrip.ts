import { useRef } from "react";
import type { ItemId, Trip } from "@/lib/model";
import { hasRecord, sameRecord } from "../../trips/liveChanges";
import { useWhenReady } from "../../ui/hooks/useWhenReady";
import type { useVisitPanels } from "./useVisitPanels";

function useTripChange(trip: Trip, saving: boolean, changed: (before: Trip) => void) {
  const shown = useRef(trip);
  useWhenReady(!saving && trip, (now) => {
    const before = shown.current;
    if (before === now) return;
    shown.current = now;
    changed(before);
  });
}

export function usePanelFollowsTrip({
  trip,
  busy,
  panels,
  reopen,
}: {
  trip: Trip;
  busy: boolean;
  panels: ReturnType<typeof useVisitPanels>;
  reopen: (id: ItemId) => void;
}) {
  useTripChange(trip, busy, (before) => {
    const panel = panels.active;
    if (before.id !== trip.id || !panel || panel.dirty || panel.fresh) return;
    const { id } = panel.initial;
    if (sameRecord(before, trip, id)) return;
    if (!hasRecord(trip, id)) return panels.discard(panel);
    if (document.activeElement?.closest(".activity-panel :is(input,textarea,select)")) return;
    reopen(id);
  });
}
