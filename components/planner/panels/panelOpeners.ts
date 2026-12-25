import {
  type Category,
  type ItemDraft,
  type AgendaItem,
  type Route,
  type Journey,
  libraryItem,
  type Trip,
} from "@/lib/model";
import type { Selection } from "../../selection/selection";
import { placeLeg, savedLegs } from "../../transport/journeyDraft";
import { blankItem } from "../../ui/items";
import type { Overlay } from "../dialogs/overlay";
import type { PlannerTab } from "../usePlanner";
import { useVisitPanels, type VisitEditor } from "./useVisitPanels";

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
  planningFor: { id: string };
  workingDay: string;
  group: Selection;
  panels: ReturnType<typeof useVisitPanels>;
  open: (overlay: Overlay) => void;
  setError: (error: null) => void;
  setResult: (text: string) => void;
}) {
  function addStay(day: string, hotel?: string, candidates?: string[]) {
    panels.visit({
      kind: "item",
      base: trip,
      fresh: true,
      initial: {
        ...blankItem(day, null, "hotel"),
        activityId: hotel,
        title: trip.activities.find((a) => a.id === hotel)?.name ?? "",
      },
      travelerId,
      stayCandidates: candidates,
      dirty: !!candidates,
    });
  }
  const show = (m: Overlay | VisitEditor) => {
    if (group.active) group.cancel();
    setError(null);
    if (m.kind === "split" && !trip.travelers.length && (!m.mode || m.mode === "new")) {
      open({ kind: "travelers" });
      return;
    }
    if (m.kind === "item" && m.initial.category === "hotel" && m.initial.date)
      return addStay(m.initial.date, m.initial.activityId);
    if (m.kind === "item") return panels.visit({ ...m, travelerId, fromAgenda: tab === "agenda" });
    open(m);
  };
  function openJourney(journey: Journey, part?: string, drop?: { day: string; time: string }, day?: string) {
    if (group.active) group.cancel();
    setError(null);
    const target = { kind: "journey" as const, id: journey.id, part, clicked: day ? { day } : undefined };
    if (!drop) return panels.switchTo(target);
    const legs = savedLegs(trip, journey, travelerId).map((leg) =>
      leg.id === part ? placeLeg(leg, drop.day, drop.time) : leg,
    );
    panels.switchTo({ ...target, open: "when", unsaved: legs, base: trip });
  }
  function addJourney(day = workingDay, time?: string, route?: Route) {
    if (group.active) group.cancel();
    setError(null);
    setResult("");
    panels.visit({
      kind: "item",
      base: trip,
      fresh: true,
      travelerId: planningFor.id,
      initial: { ...blankItem(day, time ?? null, "transport"), route },
      dirty: !!time || !!route,
    });
  }
  const edit = (id: string, day?: string) => {
    const journey = trip.journeys.find((j) => j.legs.some((l) => l.id === id));
    if (journey) return openJourney(journey, id, undefined, day);
    const activity = trip.activities.find((a) => a.id === id);
    const item = activity ? libraryItem(trip, activity) : entries.find((i) => i.id === id);
    if (!item) return;
    if (group.active) group.cancel();
    setError(null);
    if (activity) return panels.switchTo({ kind: "details", id, visits: false });
    const clicked = day ? { day, itemDate: item.date } : undefined;
    panels.switchTo({ kind: item.kind === "stay" ? "stay" : "placed", id, clicked });
  };
  const adjust = (visit: ItemDraft) => {
    if (entries.some((item) => item.id === visit.id))
      panels.switchTo({ kind: "placed", id: visit.id, open: "when", unsaved: visit });
    else show({ kind: "item", initial: visit, fresh: true, base: trip, open: "when" });
  };
  const add = (
    date: string | null,
    time?: string,
    category: Category = "activity",
    parentId?: string,
    title = "",
  ) =>
    show({
      kind: "item",
      initial: { ...blankItem(date, time || null, category), title, endTime: null, parentId },
      fresh: true,
      dirty: !!title,
      base: trip,
    });

  return { addStay, show, openJourney, addJourney, edit, adjust, add };
}
