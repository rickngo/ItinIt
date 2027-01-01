import { loadTripList, type TripList } from "@/lib/cloud";
import { idsOf, joined, only, type Scope } from "@/lib/scope";

/** Milliseconds. Many changes at once are loaded together, while a single one shows right away. */
const loadGap = 1000;
const longestPause = 32_000;

type Source = {
  list: () => TripList;
  /** Goes up with everything that is written, to notice a list that raced it. */
  writes: () => number;
  loaded: (list: TripList) => void;
  raced: (list: TripList) => void;
};

/** Loads what friends changed. One load at a time, never during a save, and again after a failure. */
export function createRefreshing({ list, writes, loaded, raced }: Source) {
  let wanted: Scope | undefined;
  let loading = false;
  let saving = false;
  let lastLoad = -loadGap;
  let wake: (() => void) | undefined;
  let visit = 0;
  const heard = new Map<string, number>();

  const isSaving = () => saving;
  const want = (scope: Scope) => (wanted = joined(wanted, scope));

  async function othersToo() {
    const early = lastLoad + loadGap - performance.now();
    // eslint-disable-next-line no-restricted-properties -- Changes that come close together share one load.
    if (early > 0) await new Promise((resolve) => window.setTimeout(resolve, early));
  }

  async function pause(time: number) {
    await new Promise<void>((resolve) => {
      wake = resolve;
      // eslint-disable-next-line no-restricted-properties -- A failing server gets a pause between tries.
      window.setTimeout(resolve, time);
    });
    wake = undefined;
  }

  function take() {
    const asked = wanted;
    wanted = undefined;
    return asked;
  }

  async function loadWanted() {
    let time = 1000;
    while (wanted && !isSaving()) {
      await othersToo();
      const asked = isSaving() ? undefined : take();
      if (!asked) return;
      const [before, asker] = [writes(), visit];
      lastLoad = performance.now();
      const answer = await loadTripList(list, { only: idsOf(asked) }).catch(() => undefined);
      if (asker !== visit) continue;
      if (!answer) {
        if (time > longestPause) return;
        want(asked);
        await pause(time);
        time *= 2;
      } else if (isSaving() || writes() !== before) {
        // A list that raced a save can miss a new trip. Ask again.
        raced(answer);
        want(asked);
      } else loaded(answer);
    }
  }

  async function refresh(scope: Scope = "all") {
    want(scope);
    if (loading) return wake?.();
    if (saving) return;
    loading = true;
    try {
      await loadWanted();
    } finally {
      loading = false;
    }
  }

  return {
    want,
    refresh,
    /** Coming back to the tab is told in two ways at once. A load that has just begun answers both. */
    returned: () => {
      if (!loading || wake) void refresh();
    },
    hear: (id: string, revision: number | null) => {
      if (saving && revision !== null) return void heard.set(id, Math.max(revision, heard.get(id) ?? 0));
      const { trips, closed } = list();
      const listed = trips.find((c) => c.trip.id === id);
      if (listed && revision !== null && listed.revision >= revision) return;
      void refresh(listed || closed.some((t) => t.id === id) ? only(id) : "all");
    },
    begin: () => {
      saving = true;
    },
    settle: () => {
      saving = false;
      const { trips } = list();
      for (const [id, revision] of heard) {
        const listed = trips.find((c) => c.trip.id === id);
        if (!listed) want("all");
        else if (listed.revision < revision) want(only(id));
      }
      heard.clear();
      if (wanted) void refresh(wanted);
    },
    stop: () => {
      visit++;
      wanted = undefined;
      wake?.();
    },
  };
}
