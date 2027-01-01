import { useMemo } from "react";
import { type Account, isOpened, type ListedTrip } from "@/lib/cloud";
import { agendaItems } from "@/lib/model";
import { firstOf } from "@/lib/sure";
import type { TripsStore } from "../trips/useTrips";
import type { useAppearance } from "./layout/Appearance";
import { useSaveQueue } from "./saving/useSaveQueue";
import { usePlace } from "./usePlace";
import { useTripColors } from "./useTripColors";
import { useTripView } from "./useTripView";

export type PlannerProps = {
  store: TripsStore;
  account: Account;
  cloud: ListedTrip[];
  appearance: ReturnType<typeof useAppearance>;
};

/** The trip on screen, with the edits that are still being saved, and who looks at it. */
export function useOpenTrip({ store, account, cloud, appearance }: PlannerProps) {
  const opened = cloud.filter(isOpened);
  const place = usePlace(opened);
  const queue = useSaveQueue(store);
  const cloudTrip = opened.find((c) => c.trip.id === place.trip) ?? firstOf(opened);
  const trip = queue.shown(cloudTrip.trip);
  const names = useTripView(trip, cloudTrip, account.id);
  const items = useMemo(() => agendaItems(trip), [trip]);
  const { colors, ...palette } = useTripColors(
    "itinit.colors." + account.id + "." + trip.id,
    appearance.design,
  );
  return {
    place,
    queue,
    cloudTrip,
    trip,
    historyKey: account.id + "/" + trip.id,
    names,
    items,
    colors,
    palette,
  };
}
export type OpenTrip = ReturnType<typeof useOpenTrip>;
