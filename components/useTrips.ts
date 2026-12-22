import { useCallback, useEffect, useRef, useState } from "react";
import {
  cloudConfigured,
  getAccount,
  loadCloudTrips,
  onSignedOut,
  watchTrips,
  type Account,
  type CloudTrip,
} from "@/lib/cloud";
import { eraseOffline, readOffline, type OfflineCopy } from "@/lib/offline";

export type TripsStore = ReturnType<typeof useTrips>;

const sameEntry = (a: CloudTrip, b: CloudTrip) =>
  a.revision === b.revision &&
  a.role === b.role &&
  a.automatic === b.automatic &&
  JSON.stringify([a.access, a.labels, a.members]) === JSON.stringify([b.access, b.labels, b.members]);

// Keep the object of an unchanged trip, and never step back behind a save that
// finished while an older list was still loading.
function adopt(current: CloudTrip[], rows: CloudTrip[]) {
  return rows.map((row) => {
    const known = current.find((c) => c.trip.id === row.trip.id);
    return known && (known.revision > row.revision || sameEntry(known, row)) ? known : row;
  });
}

/** The signed-in account, its cloud trips and other people's changes to them. */
export function useTrips() {
  const [account, setAccount] = useState<Account | null>(null);
  const [trips, setTrips] = useState<CloudTrip[]>();
  const [offline, setOffline] = useState<OfflineCopy | null>(null);
  const [error, setError] = useState("");
  const [loadedAt, setLoadedAt] = useState(0);
  // A list from the server waits here until no edit would be disturbed.
  const [incoming, setIncoming] = useState<CloudTrip[]>();
  const [interestSignal, setInterestSignal] = useState(0);
  const known = useRef<CloudTrip[]>([]);
  known.current = trips ?? [];

  // The planner holds this lock while it writes.
  const lock = useRef(false);
  const writes = useRef(0);
  const loading = useRef(false);
  const wanted = useRef(false);

  const refresh = useCallback(async () => {
    wanted.current = true;
    if (loading.current || lock.current) return;
    loading.current = true;
    try {
      while (wanted.current && !lock.current) {
        wanted.current = false;
        const before = writes.current;
        const rows = await loadCloudTrips();
        // A list that raced a save can miss a new trip. Ask again.
        if (lock.current || writes.current !== before) wanted.current = true;
        else setIncoming(rows);
      }
    } catch {
      // The next signal, focus or reconnection tries again. A save reports its own failure.
    } finally {
      loading.current = false;
    }
  }, []);

  const open = useCallback(async () => {
    setError("");
    const copy = readOffline();
    if (copy && !navigator.onLine) return setOffline(copy);
    // A connected device can still have no route to the server. Don't leave a
    // traveler waiting when there is something to read.
    const waiting = copy && window.setTimeout(() => setOffline(copy), 5000);
    try {
      const user = await getAccount();
      const rows = user ? await loadCloudTrips() : [];
      if (!rows.length) eraseOffline();
      setAccount(user);
      setTrips(rows);
      setLoadedAt(Date.now());
      setOffline(null);
    } catch (e) {
      if (copy) setOffline(copy);
      else setError(e instanceof Error ? e.message : "Your trips could not be loaded.");
    } finally {
      if (waiting) window.clearTimeout(waiting);
    }
  }, []);

  useEffect(() => {
    if (!cloudConfigured) return;
    void open();
    return onSignedOut(() => {
      eraseOffline();
      setOffline(null);
      setAccount(null);
      setTrips([]);
    });
  }, [open]);

  const accountId = account?.id;
  useEffect(() => {
    if (!accountId) return;
    const stop = watchTrips(
      accountId,
      ({ event, trip, revision }) => {
        if (event === "interest") return setInterestSignal((n) => n + 1);
        const entry = known.current.find((c) => c.trip.id === trip);
        // Our own saves come back too. Only load what we don't have.
        if (!lock.current && entry && revision !== null && entry.revision >= revision) return;
        void refresh();
      },
      () => {
        void refresh();
        setInterestSignal((n) => n + 1);
      },
    );
    const returned = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", returned);
    window.addEventListener("online", returned);
    document.addEventListener("visibilitychange", returned);
    return () => {
      stop();
      window.removeEventListener("focus", returned);
      window.removeEventListener("online", returned);
      document.removeEventListener("visibilitychange", returned);
    };
  }, [accountId, refresh]);

  // Leave the offline copy as soon as the server answers again.
  useEffect(() => {
    if (!offline) return;
    const retry = () => void open();
    window.addEventListener("online", retry);
    const timer = window.setInterval(() => {
      if (navigator.onLine) retry();
    }, 30_000);
    return () => {
      window.removeEventListener("online", retry);
      window.clearInterval(timer);
    };
  }, [offline, open]);

  return {
    account,
    setAccount,
    trips,
    setTrips,
    offline,
    error,
    open,
    refresh,
    loadedAt,
    lock,
    incoming,
    interestSignal,
    /** Record a finished write, so that an older list can't replace it. */
    wrote: () => {
      writes.current++;
      // The waiting list may hold news about another trip.
      if (incoming) wanted.current = true;
      setIncoming(undefined);
    },
    /** Run after releasing the lock, to pick up signals that arrived during a save. */
    settle: () => {
      if (wanted.current) void refresh();
    },
    apply: (rows: CloudTrip[]) => {
      setTrips((current) => adopt(current ?? [], rows));
      setLoadedAt(Date.now());
      setIncoming(undefined);
    },
    /** Hand over a list that the planner may not be ready to show. */
    hold: setIncoming,
    /** Load now and hand back the list, without waiting for a quiet moment. */
    reload: async () => {
      const rows = await loadCloudTrips();
      writes.current++;
      return rows;
    },
  };
}
