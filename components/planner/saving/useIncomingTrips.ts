import { useEffect } from "react";
import { useWhenReady } from "../../ui/hooks/useWhenReady";
import { type Account, type CloudTrip, isOpened, type ListedTrip } from "@/lib/cloud";
import type { TripId, Trip } from "@/lib/model";
import { eraseOffline, keepOffline } from "@/lib/offline";
import { goneMessage } from "../../trips/goneMessage";
import type { ActivityEdits } from "../../library/useActivityEdits";
import { useQuiet } from "../../ui/hooks/useQuiet";
import type { TripsStore } from "../../trips/useTrips";
import { useVisitPanels } from "../panels/useVisitPanels";

export function useIncomingTrips({
  store,
  account,
  cloud,
  cloudTrip,
  trip,
  inUse,
  unsaved,
  panels,
  edits,
  open,
  openTrip,
  setResult,
}: {
  store: TripsStore;
  account: Account;
  cloud: ListedTrip[];
  cloudTrip: CloudTrip;
  trip: Trip;
  inUse: boolean;
  unsaved: boolean;
  panels: ReturnType<typeof useVisitPanels>;
  edits: ActivityEdits;
  open: (overlay: null) => void;
  openTrip: (id: TripId) => void;
  setResult: (text: string) => void;
}) {
  const { incoming, loadedAt } = store;
  const quiet = useQuiet(!!incoming);
  const gone = !!incoming && !incoming.some((c) => c.trip.id === trip.id);
  const damaged = !!(incoming?.find((c) => c.trip.id === trip.id) ?? cloudTrip).trouble;
  const waits = inUse || ((gone || damaged) && unsaved) || !quiet;
  useWhenReady(!waits && incoming, (rows) => {
    const next = rows.find(isOpened);
    if (gone) {
      const { title } = trip;
      edits.forget(trip.id);
      panels.forget(trip.id);
      open(null);
      if (next) {
        openTrip(next.trip.id);
        setResult(goneMessage(title));
      } else eraseOffline();
    } else {
      const added = rows.find((c) => c.role === "editor" && !cloud.some((old) => old.trip.id === c.trip.id));
      if (added) setResult("“" + added.trip.title + "” is now in My trips");
    }
    store.apply(rows, gone && !next ? trip.title : undefined);
  });
  useEffect(() => {
    keepOffline(account, cloudTrip);
  }, [account, cloudTrip, loadedAt]);

  return { gone, damaged };
}
