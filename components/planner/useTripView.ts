import { useMemo } from "react";
import type { CloudTrip } from "@/lib/cloud";
import { type AccountId, itineraryNames, newId, newRow, type Trip } from "@/lib/model";
import { useStored } from "../ui/hooks/useStored";

const nobody = newId();

export function useTripView(trip: Trip, cloudTrip: CloudTrip, accountId: AccountId) {
  const viewKey = "itinit.traveler-view." + accountId + "." + trip.id;
  const identity = cloudTrip.access.selfId ?? undefined;
  const labels = useMemo(() => itineraryNames(trip, cloudTrip.labels), [trip, cloudTrip]);
  const self = trip.travelers.find((t) => t.id === identity);
  const view = useStored(viewKey, "session");
  const defaultPerson = self ??
    trip.travelers[0] ?? { ...newRow(trip, identity ?? nobody), name: "Traveler" };
  const viewer = trip.travelers.find((t) => t.id === view.value) ?? defaultPerson;
  const planningFor = trip.travelers.find((t) => t.id === viewer.id) ?? defaultPerson;
  const travelerId = viewer.id;

  return { identity, labels, viewer, planningFor, travelerId, select: view.save };
}
