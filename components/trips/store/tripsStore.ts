import type { ActivityId, AccountId, TripId } from "@/lib/model";
import type { AccountSettings } from "@/lib/accountSettings";
import {
  type Account,
  type CloudTrip,
  createCloudTrip,
  isOpened,
  laterOf,
  type ListedTrip,
  type NewTrip,
  loadTripList,
  onSignedOut,
  type TripList,
  type TripRequest,
  watchTrips,
} from "@/lib/cloud";
import { only, type Scope } from "@/lib/scope";
import { createOpening } from "./opening";
import { createRefreshing } from "./refreshing";
import { createTripsState } from "./tripsState";

type InterestListener = (activities: Scope<ActivityId>, tripId?: TripId) => void;
type TripsChange = ListedTrip[] | ((current: ListedTrip[]) => ListedTrip[]);

const sameTrip = (a: ListedTrip, b: ListedTrip) =>
  a.revision === b.revision &&
  a.unopened === b.unopened &&
  a.role === b.role &&
  a.automatic === b.automatic &&
  JSON.stringify([a.access, a.labels, a.members, a.trouble]) ===
    JSON.stringify([b.access, b.labels, b.members, b.trouble]);

// Keep the object of an unchanged trip.
function adopt(current: ListedTrip[], rows: ListedTrip[]) {
  return rows.map((row) => {
    const known = current.find((c) => c.trip.id === row.trip.id);
    return known && sameTrip(known, row) ? known : laterOf(known, row);
  });
}

/** The account and its trips, and everything that keeps them up to date. The page only shows what is in here. */
export function createTripsStore() {
  const holder = createTripsState();
  const { read, set } = holder;
  let writes = 0;
  let replaced = new Set<ListedTrip[]>();
  const interestListeners = new Set<InterestListener>();

  const shown = () => read().trips ?? [];
  const list = (): TripList => ({ trips: read().incoming ?? shown(), closed: read().closed });
  const openedTrip = (id: TripId) =>
    shown()
      .filter(isOpened)
      .find((c) => c.trip.id === id);

  function setTrips(change: TripsChange) {
    set({ trips: typeof change === "function" ? change(shown()) : change });
  }

  function hold(rows?: ListedTrip[]) {
    const { incoming } = read();
    if (!rows) replaced = new Set();
    else if (incoming) replaced.add(incoming);
    set({ incoming: rows });
  }

  const opening = createOpening(holder);
  const refreshing = createRefreshing({
    list,
    writes: () => writes,
    loaded: ({ trips, closed }) => {
      set({ closed });
      hold(trips);
    },
    raced: ({ closed }) => set({ closed }),
  });

  function tellInterest(...change: Parameters<InterestListener>) {
    for (const listener of interestListeners) listener(...change);
  }
  const photosChanged = () => set({ photoSignal: read().photoSignal + 1 });

  function wrote(saved?: CloudTrip) {
    writes++;
    if (saved) setTrips((trips) => trips.map((c) => (c.trip.id === saved.trip.id ? saved : c)));
    if (read().incoming) refreshing.want("all");
    hold(undefined);
  }

  async function reload(request?: TripRequest) {
    const { trips, closed } = await loadTripList(list, request);
    set({ closed });
    writes++;
    return trips;
  }

  async function openTrip(id: TripId): Promise<"opened" | "closed" | "gone"> {
    if (!openedTrip(id)) {
      const opened = (await reload({ only: [id], open: [id] })).find((c) => c.trip.id === id);
      const put = (rows: ListedTrip[]) =>
        rows.flatMap((c) => (c.trip.id !== id ? [c] : opened ? [laterOf(c, opened)] : []));
      const { incoming } = read();
      if (incoming) hold(put(incoming));
      setTrips(put);
    }
    if (openedTrip(id)) return "opened";
    return read().closed.some((t) => t.id === id) ? "closed" : "gone";
  }

  return {
    read,
    subscribe: holder.subscribe,
    connect: () => {
      void opening.open();
      return onSignedOut(opening.signedOut);
    },
    /** Listens to what friends do, for as long as somebody is signed in. */
    watch: (accountId: AccountId) => {
      const stop = watchTrips(
        accountId,
        (signal) => {
          if (signal.event === "photo") photosChanged();
          else if (signal.event === "interest")
            tellInterest(signal.activity ? only(signal.activity) : "all", signal.trip);
          else refreshing.hear(signal.trip, signal.revision);
        },
        () => {
          void refreshing.refresh();
          tellInterest("all");
          photosChanged();
        },
      );
      return () => {
        stop();
        refreshing.stop();
      };
    },
    returned: refreshing.returned,
    retry: () => {
      if (navigator.onLine) void opening.open();
    },
    actions: {
      setAccount: (account: Account) => set({ account }),
      keepSettings: (settings: AccountSettings) => {
        const { account } = read();
        if (account) set({ account: { ...account, settings } });
      },
      setTrips,
      open: () => {
        set({ error: "" });
        void opening.open();
      },
      refresh: refreshing.refresh,
      onInterest: (listener: InterestListener) => {
        interestListeners.add(listener);
        return () => void interestListeners.delete(listener);
      },
      openedTrip,
      latest: (id: TripId) => openedTrip(id)?.trip,
      wrote,
      begin: refreshing.begin,
      settle: refreshing.settle,
      /** Shows these trips. News that came in after them keeps waiting. */
      apply: (rows: ListedTrip[]) => {
        set({ trips: adopt(shown(), rows), loadedAt: Date.now() });
        if (!replaced.has(rows)) hold(undefined);
      },
      hold,
      reload,
      openTrip,
      create: async (created: NewTrip) => {
        const made = await createCloudTrip(created);
        wrote();
        setTrips((trips) => [made, ...trips]);
        return made;
      },
      openAnother: async (id: TripId) => {
        for (const { trip } of shown())
          if (trip.id !== id && (await openTrip(trip.id)) === "opened") return trip.id;
      },
    },
  };
}
