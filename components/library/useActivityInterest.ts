import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { AccountId, ActivityId, TripId } from "@/lib/model";
import type { Scope } from "@/lib/scope";
import { useListener } from "../ui/hooks/useListener";
import { createInterestStore } from "./interestStore";

type ListenForInterest = (listener: (activities: Scope<ActivityId>, tripId?: TripId) => void) => () => void;

export function useActivityInterest(tripId: TripId, viewer: AccountId, listen: ListenForInterest) {
  const store = useMemo(() => createInterestStore(tripId, viewer), [tripId, viewer]);
  const { rows, loaded, error, unsaved, writing } = useSyncExternalStore(
    store.subscribe,
    store.read,
    store.read,
  );
  useEffect(() => {
    store.load();
    const stopListening = listen((activities, trip = tripId) => {
      if (trip === tripId) store.load(activities);
    });
    return () => {
      stopListening();
      store.stop();
    };
  }, [store, tripId, listen]);
  useListener("window", ["focus", "online"], store.returned);

  const byActivity = useMemo(() => Map.groupBy(rows, (row): string => row.activityId), [rows]);
  return {
    byActivity,
    viewer,
    toggle: store.toggle,
    writing,
    refresh: () => store.load(),
    disabled: writing || !loaded,
    error,
    unsaved,
  };
}
export type Interest = ReturnType<typeof useActivityInterest>;
