import type { TripId } from "@/lib/model";
import { loadTripList, type TripList } from "@/lib/cloud";
import { idsOf, only } from "@/lib/scope";
import { createLoading } from "../../ui/loading";

type Source = {
  list: () => TripList;
  writes: () => number;
  loaded: (list: TripList) => void;
  raced: (list: TripList) => void;
};

export function createRefreshing({ list, writes, loaded, raced }: Source) {
  const { isSaving, settle, want, refresh, ...loading } = createLoading<TripId, TripList>({
    load: (asked) => loadTripList(list, { only: idsOf(asked) }),
    writes,
    loaded,
    raced,
    gap: 1000,
  });
  const heard = new Map<TripId, number>();

  return {
    ...loading,
    want,
    refresh,
    hear: (id: TripId, revision: number | null) => {
      if (isSaving() && revision !== null) return void heard.set(id, Math.max(revision, heard.get(id) ?? 0));
      const { trips, closed } = list();
      const listed = trips.find((c) => c.trip.id === id);
      if (listed && revision !== null && listed.revision >= revision) return;
      void refresh(listed || closed.some((t) => t.id === id) ? only(id) : "all");
    },
    settle: () => {
      const { trips } = list();
      for (const [id, revision] of heard) {
        const listed = trips.find((c) => c.trip.id === id);
        if (!listed) want("all");
        else if (listed.revision < revision) want(only(id));
      }
      heard.clear();
      settle();
    },
  };
}
