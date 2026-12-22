import { useEffect, useMemo, useState } from "react";
import type { CloudTrip } from "@/lib/cloud";
import { type Trip, itineraryNames, newRow } from "@/lib/model";

/** Whose itinerary is on screen, and what everyone is called there. */
export function useTripView(trip: Trip, cloudEntry: CloudTrip, accountId: string) {
  const viewKey = "itinit.traveler-view." + accountId + "." + trip.id;
  const identity = cloudEntry.access.selfId ?? undefined;
  const labels = useMemo(() => itineraryNames(trip, cloudEntry.labels), [trip, cloudEntry]);
  const self = trip.travelers.find((t) => t.id === identity);
  const profiles = [
    ...trip.travelers,
    // Old plans could be named before anyone was assigned. Keep them reachable.
    ...trip.splits.flatMap((s) =>
      s.paths.filter((p) => !p.travelerIds.length).map((p) => ({ ...newRow(trip, p.id), name: p.name })),
    ),
  ];
  const [view, setView] = useState<{ key: string; id: string }>();
  useEffect(() => {
    try {
      setView({ key: viewKey, id: sessionStorage.getItem(viewKey) ?? "" });
    } catch {
      setView(undefined);
    }
  }, [viewKey]);
  const defaultPerson = self ??
    trip.travelers[0] ?? { ...newRow(trip, identity ?? "unassigned"), name: "Traveler" };
  const viewer =
    profiles.find((t) => view?.key === viewKey && t.id === view.id) ?? self ?? profiles[0] ?? defaultPerson;
  // A legacy path label can open a schedule, but it is never a guest's name or ID.
  const planningFor = trip.travelers.find((t) => t.id === viewer.id) ?? defaultPerson;
  const travelerId = viewer.id;

  function select(id: string) {
    setView({ key: viewKey, id });
    try {
      sessionStorage.setItem(viewKey, id);
    } catch {
      /* The current tab can still switch. */
    }
  }
  return { identity, labels, profiles, viewer, planningFor, travelerId, select };
}
