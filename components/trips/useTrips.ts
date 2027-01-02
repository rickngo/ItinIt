import { useEffect, useState, useSyncExternalStore } from "react";
import { cloudConfigured } from "@/lib/cloud";
import { useListener } from "../ui/hooks/useListener";
import { useReconnect } from "../ui/hooks/useReconnect";
import { createTripsStore } from "./store/tripsStore";
import { usePhotos } from "./usePhotos";

export type TripsStore = ReturnType<typeof useTrips>;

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

  useReconnect(store.retry, !!offline);

  return { ...state, ...store.actions, photos };
}
