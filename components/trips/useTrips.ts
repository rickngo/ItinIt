import { useEffect, useState, useSyncExternalStore } from "react";
import { cloudConfigured } from "@/lib/cloud";
import { useListener } from "../ui/hooks/useListener";
import { createTripsStore } from "./store/tripsStore";
import { usePhotos } from "./usePhotos";

export type TripsStore = ReturnType<typeof useTrips>;

/** Connects the page to the store behind it. */
export function useTrips() {
  const [store] = useState(createTripsStore);
  const state = useSyncExternalStore(store.subscribe, store.read, store.read);
  const { account, trips, offline, photoSignal } = state;
  const photos = usePhotos(account?.id, trips, photoSignal);

  useEffect(() => {
    if (!cloudConfigured) return;
    return store.connect();
  }, [store]);

  const accountId = account?.id;
  useEffect(() => {
    if (!accountId) return;
    return store.watch(accountId);
  }, [accountId, store]);
  const returned = () => {
    if (document.visibilityState === "visible") store.returned();
  };
  useListener("window", ["focus", "online"], returned, { active: !!accountId });
  useListener("document", "visibilitychange", returned, { active: !!accountId });

  const waiting = !!offline;
  useEffect(() => {
    if (!waiting) return;
    // eslint-disable-next-line no-restricted-properties -- The server can come back without the browser noticing.
    const timer = window.setInterval(store.retry, 30_000);
    return () => window.clearInterval(timer);
  }, [store, waiting]);
  useListener("window", "online", store.retry, { active: waiting });

  return { ...state, ...store.actions, photos };
}
