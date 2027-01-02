import type { AccountId, ActivityId, TripId } from "@/lib/model";
import { type ActivityInterest, loadActivityInterests, setActivityInterest } from "@/lib/cloud";
import { only, type Scope } from "@/lib/scope";
import { createLoading } from "../ui/loading";
import { message } from "../ui/message";

export type InterestState = {
  rows: ActivityInterest[];
  loaded: boolean;
  error?: string;
  unsaved?: ActivityId;
  writing: boolean;
};

export function createInterestStore(tripId: TripId, viewer: AccountId) {
  let state: InterestState = { rows: [], loaded: false, writing: false };
  let writes = 0;
  const listeners = new Set<() => void>();

  function set(change: Partial<InterestState>) {
    state = { ...state, ...change };
    for (const changed of listeners) changed();
  }

  function show(fresh: ActivityInterest[], activities: Scope<ActivityId>) {
    const kept = activities === "all" ? [] : state.rows.filter((row) => !activities.has(row.activityId));
    const rows = [...kept, ...fresh];
    const same = JSON.stringify(rows) === JSON.stringify(state.rows);
    set({ rows: same ? state.rows : rows, loaded: true });
  }

  const forgetError = () => set({ error: undefined, unsaved: undefined });

  const loading = createLoading<ActivityId, ActivityInterest[]>({
    load: (asked) => loadActivityInterests(tripId, asked),
    writes: () => writes,
    loaded: (fresh, asked) => {
      show(fresh, asked);
      if (!state.unsaved || asked === "all") forgetError();
    },
    failed: (e) => set({ loaded: true, error: message(e, "Couldn’t load activity interest.") }),
  });

  async function toggle(activityId: ActivityId) {
    const { rows, loaded, writing } = state;
    if (writing || !loaded) return;
    const others = rows.filter((row) => row.activityId !== activityId || row.userId !== viewer);
    const interested = others.length === rows.length;
    writes++;
    loading.begin();
    set({
      writing: true,
      rows: interested ? [...rows, { activityId, userId: viewer, name: "" }] : others,
    });
    try {
      show(await setActivityInterest(tripId, activityId, interested), only(activityId));
      if (!state.unsaved || state.unsaved === activityId) forgetError();
    } catch (e) {
      set({ rows, error: message(e, "Couldn’t save activity interest."), unsaved: activityId });
    }
    set({ writing: false });
    loading.settle();
  }

  return {
    read: () => state,
    subscribe: (changed: () => void) => {
      listeners.add(changed);
      return () => void listeners.delete(changed);
    },
    load: (activities?: Scope<ActivityId>) => void loading.refresh(activities),
    returned: loading.returned,
    stop: loading.stop,
    toggle,
  };
}
