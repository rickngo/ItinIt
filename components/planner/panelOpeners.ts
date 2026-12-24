import type { Dates } from "@/lib/accommodation";
import {
  type Category,
  type ItemDraft,
  type AgendaItem,
  type Route,
  type Journey,
  journeysFor,
  libraryItem,
  transportLeg,
  type Trip,
} from "@/lib/model";
import type { Selection } from "../selection/selection";
import { blankItem } from "../ui/items";
import type { Overlay } from "./overlay";
import type { PlannerTab } from "./usePlanner";
import { useVisitPanels, type VisitEditor } from "./useVisitPanels";

/** Opens the form, panel or dialog for something on the trip. */
export function panelOpeners({
  trip,
  entries,
  tab,
  travelerId,
  planningFor,
  workingDay,
  group,
  panels,
  open,
  setError,
  setResult,
}: {
  trip: Trip;
  entries: AgendaItem[];
  tab: PlannerTab;
  travelerId: string;
  /** Who a new journey is for. A plan without travelers has nobody to assign. */
  planningFor: { id: string };
  workingDay: string;
  group: Selection;
  panels: ReturnType<typeof useVisitPanels>;
  open: (overlay: Overlay) => void;
  setError: (error: null) => void;
  setResult: (text: string) => void;
}) {
  function openStay(day: string, property?: string, existing?: ItemDraft, dates?: Dates, name = "") {
    const initial = existing ?? {
      ...blankItem(day, null, "hotel"),
      activityId: property,
      title: trip.activities.find((a) => a.id === property)?.name ?? name,
    };
    panels.visit({
      kind: "item",
      base: trip,
      fresh: !existing,
      initial,
      travelerId,
      stayDates: dates,
      dirty: !!dates,
    });
  }
  const show = (m: Overlay | VisitEditor) => {
    if (group.active) group.cancel();
    setError(null);
    if (m.kind === "split" && !trip.travelers.length && (!m.mode || m.mode === "new")) {
      open({ kind: "travelers" });
      return;
    }
    if (m.kind === "item" && m.initial.category === "hotel") {
      if (m.initial.date) return openStay(m.initial.date, m.initial.activityId);
      return open({ kind: "hotel" });
    }
    if (m.kind === "item") return panels.visit({ ...m, travelerId, fromAgenda: tab === "agenda" });
    open(m);
  };
  function openJourney(journey?: Journey, day = workingDay, time?: string, route?: Route) {
    setError(null);
    setResult("");
    const first = journey && transportLeg(trip, journey.legs[0]!);
    const initial = blankItem(first?.date ?? day, time ?? null, "transport");
    panels.visit({
      kind: "item",
      base: trip,
      fresh: !journey,
      travelerId: planningFor.id,
      initial: { ...initial, id: journey?.id ?? initial.id, title: first?.label ?? "", route },
      journeyTimeLeg: !time ? journey?.legs.find((leg) => leg.pending)?.id : undefined,
      journeyDrop:
        journey && time ? { day, time, legId: journey.legs.find((l) => l.pending)?.id } : undefined,
      dirty: !!time || !!route,
    });
  }
  const edit = (id: string) => {
    const journey = journeysFor(trip).find((j) => j.legs.some((l) => l.id === id));
    if (journey) return openJourney(journey);
    const activity = trip.activities.find((a) => a.id === id);
    const item = activity ? libraryItem(trip, activity) : entries.find((i) => i.id === id);
    if (!item) return;
    if (group.active) group.cancel();
    setError(null);
    if (activity) panels.switchTo({ kind: "details", id, visits: false });
    else if (item.kind === "stay") openStay(item.date, undefined, item);
    else panels.switchTo({ kind: "placed", id });
  };
  /** Opens the time of an entry, with one that was tried and overlaps something. */
  const adjust = (visit: ItemDraft) => {
    if (entries.some((item) => item.id === visit.id))
      panels.switchTo({ kind: "placed", id: visit.id, open: "when", unsaved: visit });
    else show({ kind: "item", initial: visit, fresh: true, base: trip, open: "when" });
  };
  const add = (date: string | null, time?: string, category: Category = "activity", parentId?: string) =>
    show({
      kind: "item",
      // It ends after its usual duration, which isn't known yet.
      initial: { ...blankItem(date, time || null, category), endTime: null, parentId },
      fresh: true,
      base: trip,
    });

  return { openStay, show, openJourney, edit, adjust, add };
}
