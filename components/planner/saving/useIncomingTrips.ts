import { useEffect, useEffectEvent, useRef } from "react";
import { useWaitingTrips } from "../../trips/useWaitingTrips";
import type { Account, CloudTrip } from "@/lib/cloud";
import type { Trip } from "@/lib/model";
import { eraseOffline, keepOffline } from "@/lib/offline";
import { hasRecord, sameRecord } from "../../trips/liveChanges";
import type { ActivityEdits } from "../../library/useActivityEdits";
import { useQuiet } from "../../ui/hooks/useQuiet";
import type { TripsStore } from "../../trips/useTrips";
import { useVisitPanels } from "../panels/useVisitPanels";

/** Tells what the trip was before, except for a form's own save, which ends with closing it. */
function useTripChange(trip: Trip, saving: boolean, changed: (before: Trip) => void) {
  const shown = useRef(trip);
  const tell = useEffectEvent(changed);
  useEffect(() => {
    const before = shown.current;
    // eslint-disable-next-line react-you-might-not-need-an-effect/no-event-handler -- The trip can also change on the server.
    if (saving || before === trip) return;
    shown.current = trip;
    tell(before);
  }, [trip, saving]);
}

export function useIncomingTrips({
  store,
  account,
  cloud,
  cloudEntry,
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
  cloud: CloudTrip[];
  cloudEntry: CloudTrip;
  trip: Trip;
  busy: boolean;
  inUse: boolean;
  unsaved: boolean;
  panels: ReturnType<typeof useVisitPanels>;
  edits: ActivityEdits;
  open: (overlay: null) => void;
  openTrip: (id: string) => void;
  reopen: (id: string) => void;
  setResult: (text: string) => void;
}) {
  const { incoming, loadedAt } = store;
  // Friends' changes wait while they could move or replace something in use.
  // Open visit, stay and journey forms are safe: each keeps the plan it started from.
  const quiet = useQuiet(!!incoming);
  const gone = !!incoming && !incoming.some((c) => c.trip.id === trip.id);
  // A draft for a trip that is gone stays readable until it is discarded.
  const waits = inUse || (gone && unsaved) || !quiet;
  useWaitingTrips(incoming, waits, (rows) => {
    if (gone) {
      const title = trip.title;
      edits.forget(trip.id);
      panels.forget(trip.id);
      open(null);
      if (rows[0]) {
        openTrip(rows[0].trip.id);
        setResult("“" + title + "” was deleted or is no longer shared with you");
      } else eraseOffline();
    } else {
      const added = rows.find((c) => c.role === "editor" && !cloud.some((old) => old.trip.id === c.trip.id));
      if (added) setResult("“" + added.trip.title + "” is now in My trips");
    }
    store.apply(rows);
  });
  // An untouched panel follows the plan it shows. Leave it alone once a field is in use.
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
    keepOffline(account, cloudEntry);
  }, [account, cloudEntry, loadedAt]);

  return gone;
}
