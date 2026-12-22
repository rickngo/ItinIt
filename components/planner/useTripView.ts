import { useMemo } from "react";
import type { CloudTrip } from "@/lib/cloud";
import { itineraryNames, newRow, type Trip } from "@/lib/model";
import { useStored } from "../ui/useStored";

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
  const view = useStored(viewKey, "session");
  const defaultPerson = self ??
    trip.travelers[0] ?? { ...newRow(trip, identity ?? "unassigned"), name: "Traveler" };
  const viewer = profiles.find((t) => t.id === view.value) ?? self ?? profiles[0] ?? defaultPerson;
  // A legacy path label can open a schedule, but it is never a guest's name or ID.
  const planningFor = trip.travelers.find((t) => t.id === viewer.id) ?? defaultPerson;
  const travelerId = viewer.id;

  return { identity, labels, profiles, viewer, planningFor, travelerId, select: view.save };
}
