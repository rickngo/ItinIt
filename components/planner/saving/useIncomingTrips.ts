import { useEffect, useRef } from "react";
import { useWhenReady } from "../../ui/hooks/useWhenReady";
import { type Account, type CloudTrip, isOpened, type ListedTrip } from "@/lib/cloud";
import type { TripId, ItemId, Trip } from "@/lib/model";
import { eraseOffline, keepOffline } from "@/lib/offline";
import { hasRecord, sameRecord } from "../../trips/liveChanges";
import type { ActivityEdits } from "../../library/useActivityEdits";
import { useQuiet } from "../../ui/hooks/useQuiet";
import type { TripsStore } from "../../trips/useTrips";
import { useVisitPanels } from "../panels/useVisitPanels";

function useTripChange(trip: Trip, saving: boolean, changed: (before: Trip) => void) {
  const shown = useRef(trip);
  useWhenReady(!saving && trip, (now) => {
    const before = shown.current;
    if (before === now) return;
    shown.current = now;
    changed(before);
  });
}

export function useIncomingTrips({
  store,
  account,
  cloud,
  cloudTrip,
  trip,
  busy,
  inUse,
  unsaved,
  panels,
  edits,
  open,
  openTrip,
  reopen,
  setResult,
}: {
  store: TripsStore;
  account: Account;
  cloud: ListedTrip[];
  cloudTrip: CloudTrip;
  trip: Trip;
  busy: boolean;
  inUse: boolean;
  unsaved: boolean;
  panels: ReturnType<typeof useVisitPanels>;
  edits: ActivityEdits;
  open: (overlay: null) => void;
  openTrip: (id: TripId) => void;
  reopen: (id: ItemId) => void;
  setResult: (text: string) => void;
}) {
  const { incoming, loadedAt } = store;
  const quiet = useQuiet(!!incoming);
  const gone = !!incoming && !incoming.some((c) => c.trip.id === trip.id);
  const damaged = !!(incoming?.find((c) => c.trip.id === trip.id) ?? cloudTrip).trouble;
  const waits = inUse || ((gone || damaged) && unsaved) || !quiet;
  useWhenReady(!waits && incoming, (rows) => {
    if (gone) {
      const title = trip.title;
      edits.forget(trip.id);
      panels.forget(trip.id);
      open(null);
      const next = rows.find(isOpened);
      if (next) {
        openTrip(next.trip.id);
        setResult("“" + title + "” was deleted or is no longer shared with you");
      } else eraseOffline();
    } else {
      const added = rows.find((c) => c.role === "editor" && !cloud.some((old) => old.trip.id === c.trip.id));
      if (added) setResult("“" + added.trip.title + "” is now in My trips");
    }
    store.apply(rows);
  });
  useTripChange(trip, busy, (before) => {
    const panel = panels.active;
    if (before.id !== trip.id || !panel || panel.dirty || panel.fresh) return;
    const { id } = panel.initial;
    if (sameRecord(before, trip, id)) return;
    if (!hasRecord(trip, id)) return panels.discard(panel);
    if (document.activeElement?.closest(".activity-panel :is(input,textarea,select)")) return;
    reopen(id);
  });
  useEffect(() => {
    keepOffline(account, cloudTrip);
  }, [account, cloudTrip, loadedAt]);

  return { gone, damaged };
}
