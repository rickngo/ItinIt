import {
  type Category,
  type ItemDraft,
  type AgendaItem,
  type Route,
  type Journey,
  journeysFor,
  libraryItem,
  type Trip,
} from "@/lib/model";
import type { Selection } from "../selection/selection";
import { placeLeg, savedLegs } from "../transport/journeyDraft";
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
  /** Starts a stay from this night on, at a saved hotel or one that is still to be named. */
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
    if (m.kind === "item" && m.initial.category === "hotel") {
      if (m.initial.date) return addStay(m.initial.date, m.initial.activityId);
      return open({ kind: "hotel" });
    }
    if (m.kind === "item") return panels.visit({ ...m, travelerId, fromAgenda: tab === "agenda" });
    open(m);
  };
  /** Opens transport on the itinerary, at one of its parts. A drop on the calendar says when it leaves. */
  function openJourney(journey: Journey, part?: string, drop?: { day: string; time: string }) {
    if (group.active) group.cancel();
    setError(null);
    const target = { kind: "journey" as const, id: journey.id, part };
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
  const edit = (id: string) => {
    const journey = journeysFor(trip).find((j) => j.legs.some((l) => l.id === id));
    if (journey) return openJourney(journey, id);
    const activity = trip.activities.find((a) => a.id === id);
    const item = activity ? libraryItem(trip, activity) : entries.find((i) => i.id === id);
    if (!item) return;
    if (group.active) group.cancel();
    setError(null);
    if (activity) panels.switchTo({ kind: "details", id, visits: false });
    else if (item.kind === "stay") panels.switchTo({ kind: "stay", id });
    else panels.switchTo({ kind: "placed", id });
  };
  /** Opens the time of an entry, with one that was tried and overlaps something. */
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
      // It ends after its usual duration, which isn't known yet.
      initial: { ...blankItem(date, time || null, category), title, endTime: null, parentId },
      fresh: true,
      dirty: !!title,
      base: trip,
    });

  return { addStay, show, openJourney, addJourney, edit, adjust, add };
}
