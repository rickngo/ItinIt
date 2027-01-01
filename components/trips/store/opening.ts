import { openAccount } from "@/lib/cloud";
import { eraseOffline, readOffline } from "@/lib/offline";
import { createPause } from "../../ui/timers";
import { message } from "../../ui/message";
import type { TripsStateHolder } from "./tripsState";

const patience = 5000;

export function createOpening({ set }: TripsStateHolder) {
  let settled = 0;

  async function open() {
    const copy = readOffline();
    const before = settled;
    const late = () => before !== settled;
    const waiting = createPause();
    if (copy)
      waiting.start(() => {
        if (!late()) set({ offline: copy });
      }, patience);
    try {
      if (copy && !navigator.onLine) throw Error("Offline");
      const { account, trips, closed } = await openAccount();
      if (late()) return;
      settled++;
      if (!trips.length && !closed.length) eraseOffline();
      set({ account, trips, closed, loadedAt: Date.now(), error: "", offline: null });
    } catch (e) {
      if (late()) return;
      set(copy ? { offline: copy } : { error: message(e, "Your trips could not be loaded.") });
    } finally {
      waiting.stop();
    }
  }

  return {
    open,
    signedOut: () => {
      settled++;
      eraseOffline();
      set({ offline: null, account: null, trips: [] });
    },
  };
}
