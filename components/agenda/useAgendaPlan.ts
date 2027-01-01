import { useMemo } from "react";
import { agendaItems, type SelectedId, tripDays } from "@/lib/model";
import { nightInfo } from "@/lib/stays";
import type { Selection } from "../selection/selection";
import { useItineraryNames } from "../travelers/ItineraryNames";
import type { AgendaOptions } from "./agendaProps";
import { suggestedTransport } from "./days/suggestedTransport";
import { useDayNames } from "./days/useDayNames";
import { pickItem } from "./pickItem";
import { useSeparatePlans } from "./separatePlans/useSeparatePlans";
import { useAgendaDays } from "./useAgendaDays";
import { useDayLayout } from "./useDayLayout";

export function useAgendaPlan(options: AgendaOptions, selection: Selection | undefined, available: number) {
  const { onAddStay, onEdit, onMove, onResize, ownClock, readOnly, settings, travelerId, trip } = options;
  const { follows, list } = settings;
  const { active: selecting, handlers, ids } = selection ?? {};
  const labels = useItineraryNames();
  const own = useMemo(
    () => agendaItems(trip, travelerId, follows, ownClock),
    [trip, travelerId, follows, ownClock],
  );
  const separate = useSeparatePlans(options, own, selecting);
  const { items } = separate;
  const days = useAgendaDays(options, items);
  const { places, names } = useDayNames(trip, travelerId ?? follows, { own, ...days });
  const layout = useDayLayout(options, days, available);
  const ways = useMemo(
    () => suggestedTransport(trip, travelerId, settings.closedWays),
    [trip, travelerId, settings.closedWays],
  );
  const overnights = useMemo(() => {
    const nights = tripDays(trip).slice(0, -1);
    return new Map(nights.map((day) => [day, nightInfo(trip, day, travelerId)]));
  }, [trip, travelerId]);
  // On their own, because a day redraws when it gets a new one of these.
  const stays = items.filter((item) => item.kind === "stay");
  const pick = (id: SelectedId) =>
    handlers && !readOnly ? pickItem(trip, items, { active: selecting, handlers, ids }, id) : {};
  const showAdd = !readOnly && Boolean(onAddStay);
  return {
    ...options,
    ...separate,
    ...days,
    ...layout,
    labels,
    stays,
    places,
    names,
    ways,
    overnights,
    list,
    hasFlexible: items.some((item) => item.kind === "idea" && !item.parentId),
    selecting,
    severalMonths: trip.startDate.slice(0, 7) !== trip.endDate.slice(0, 7),
    pick,
    showAdd,
    canAdd: showAdd && !selecting,
    canEdit: !readOnly && Boolean(onEdit),
    canMove: !selecting && !readOnly && Boolean(onMove),
    canResize: !selecting && !list && !readOnly && Boolean(onResize),
  };
}
export type AgendaPlan = ReturnType<typeof useAgendaPlan>;
