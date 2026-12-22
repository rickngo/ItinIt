import { useEffect, useRef } from "react";
import type { Account, CloudTrip } from "@/lib/cloud";
import type { Trip } from "@/lib/model";
import { eraseOffline, keepOffline } from "@/lib/offline";
import { hasRecord, sameRecord } from "../trips/liveChanges";
import type { ActivityEdits } from "../library/useActivityEdits";
import { useQuiet } from "../ui/useQuiet";
import type { TripsStore } from "../trips/useTrips";
import { useVisitPanels } from "./useVisitPanels";

/** Takes in other people's changes once they can't move or replace something in use. */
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
  /** An edit, dialog or selection depends on the trip as it is shown. */
  inUse: boolean;
  unsaved: boolean;
  panels: ReturnType<typeof useVisitPanels>;
  edits: ActivityEdits;
  open: (overlay: null) => void;
  openTrip: (id: string) => void;
  /** Opens a visit, stay or journey again on the newer plan. */
  reopen: (id: string) => void;
  setResult: (text: string) => void;
}) {
  const { incoming, loadedAt } = store;
  // Friends' changes wait while they could move or replace something in use.
  // Open visit, stay and journey forms are safe: each keeps the plan it started from.
  const quiet = useQuiet(!!incoming);
  const gone = !!incoming && !incoming.some((c) => c.trip.id === trip.id);
  // A draft for a trip that is gone stays readable until it is discarded.
  const held = inUse || (gone && unsaved);
  useEffect(() => {
    if (!incoming || held || !quiet()) return;
    if (gone) {
      const title = trip.title;
      edits.forget(trip.id);
      panels.forget(trip.id);
      open(null);
      if (incoming.length) {
        openTrip(incoming[0].trip.id);
        setResult("“" + title + "” was deleted or is no longer shared with you");
      } else eraseOffline();
    } else {
      const added = incoming.find(
        (c) => c.role === "editor" && !cloud.some((old) => old.trip.id === c.trip.id),
      );
      if (added) setResult("“" + added.trip.title + "” is now in My trips");
    }
    store.apply(incoming);
  });
  // An untouched panel follows the plan it shows. Leave it alone once a field is in use.
  const shown = useRef(trip);
  useEffect(() => {
    // A form's own save ends with closing it.
    if (busy) return;
    const before = shown.current;
    shown.current = trip;
    const panel = panels.active;
    if (before === trip || before.id !== trip.id || !panel || panel.dirty || panel.fresh) return;
    const { id } = panel.initial;
    if (sameRecord(before, trip, id)) return;
    if (!hasRecord(trip, id)) return panels.discard(panel);
    if (document.activeElement?.closest(".activity-panel :is(input,textarea,select)")) return;
    reopen(id);
  });
  useEffect(() => keepOffline(account, cloudEntry), [account, cloudEntry, loadedAt]);

  /** The open trip was deleted, or is no longer shared. */
  return gone;
}
