import type { TripId, Trip } from "@/lib/model";
import type { TripsStore } from "../../trips/useTrips";

export class EarlierEditError extends Error {
  constructor() {
    super("An earlier change wasn’t saved.");
    this.name = "EarlierEditError";
  }
}

type Save<T> = {
  id: TripId;
  /** What to show until it is saved. Without it, nothing shows and no other change can start. */
  plan?: Trip;
  background: boolean;
  /** The plan on top of another trip, or nothing when it depends on a change that failed. */
  replan?: (trip: Trip) => Trip | undefined;
  write: (plan?: Trip) => Promise<T>;
};
type Waiting = Pick<Save<unknown>, "id" | "plan" | "replan"> & { blocked?: boolean };
type QueueState = {
  ahead: Record<string, Trip>;
  /** What showed again after the last failure, so that the calendar can show where a plan went back to. */
  returned?: Trip;
  busy: boolean;
  pending: boolean;
};

/** Saves one change after the other. A change that fails takes along only those that depend on it. */
export function createSaveQueue({ begin, latest, settle }: Pick<TripsStore, "begin" | "latest" | "settle">) {
  let state: QueueState = { ahead: {}, busy: false, pending: false };
  const listeners = new Set<() => void>();
  let waiting: Waiting[] = [];
  let last: Promise<unknown> = Promise.resolve();

  function set(change: Partial<QueueState>) {
    state = { ...state, ...change };
    for (const changed of listeners) changed();
  }

  function aheadWith(id: TripId, trip?: Trip) {
    const { [id]: _, ...others } = state.ahead;
    return trip ? { ...others, [id]: trip } : others;
  }

  function leaveOut(failed: Waiting) {
    const { id } = failed;
    const saved = latest(id);
    let shown = saved;
    for (const save of waiting) {
      if (save === failed || save.id !== id || save.blocked) continue;
      const plan = shown && save.replan?.(shown);
      if (!plan) save.blocked = true;
      else if (save.plan) shown = save.plan = plan;
    }
    set({ ahead: aheadWith(id, shown === saved ? undefined : shown), returned: shown });
  }

  async function take<T>(save: Waiting, write: Save<T>["write"]) {
    if (save.blocked) throw new EarlierEditError();
    try {
      return await write(save.plan);
    } catch (e) {
      leaveOut(save);
      throw e;
    }
  }

  async function run<T>({ id, plan, background, replan, write }: Save<T>): Promise<T> {
    if (!background && state.busy) throw Error("Please wait for the current change to finish.");
    const save: Waiting = { id, plan, replan };
    waiting.push(save);
    begin();
    set({ busy: state.busy || !background, pending: true });
    if (plan) set({ ahead: aheadWith(id, plan) });
    const turn = last
      .then(() => take(save, write))
      .finally(() => {
        waiting = waiting.filter((other) => other !== save);
        if (!background) set({ busy: false });
        if (waiting.length) return;
        set({ ahead: {}, pending: false });
        settle();
      });
    last = turn.catch(() => undefined);
    return turn;
  }

  return {
    read: () => state,
    subscribe: (changed: () => void) => {
      listeners.add(changed);
      return () => void listeners.delete(changed);
    },
    run,
    current: (trip: Trip) => state.ahead[trip.id] ?? latest(trip.id) ?? trip,
  };
}
