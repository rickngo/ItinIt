import { openAccount } from "@/lib/cloud";
import { eraseOffline, readOffline } from "@/lib/offline";
import { message } from "../../ui/message";
import type { TripsStateHolder } from "./tripsState";

/** Milliseconds. A connected device can still have no route to the server. */
const patience = 5000;

/** Loads the account and its trips, and shows the copy on the device while that isn’t possible. */
export function createOpening({ set }: TripsStateHolder) {
  // Several tries can be on their way. Once one has settled what is shown, the others came too late.
  let settled = 0;

  async function open() {
    const copy = readOffline();
    const before = settled;
    const late = () => before !== settled;
    const waiting =
      copy &&
      // eslint-disable-next-line no-restricted-properties -- It limits how long the server may take.
      window.setTimeout(() => {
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
      if (waiting) window.clearTimeout(waiting);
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
