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
import { useWorkspace } from "./useWorkspace";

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
  workspace,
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
  workspace: ReturnType<typeof useWorkspace>;
  open: (overlay: Overlay) => void;
  setError: (error: null) => void;
  setResult: (text: string) => void;
}) {
  function openStay(day: string, property?: string, existing?: ItemDraft, dates?: Dates, name = "") {
    workspace.closeDrawer();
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
  const show = (m: Overlay | (VisitEditor & { kind: "picker" })) => {
    if (group.active) group.cancel();
    setError(null);
    if (m.kind === "split" && !trip.travelers.length && (!m.mode || m.mode === "new")) {
      open({ kind: "travelers" });
      return;
    }
    if (m.kind === "item" && m.initial.category === "hotel") {
      if (m.initial.date)
        return openStay(m.initial.date, m.initial.activityId, m.fresh ? undefined : m.initial);
      if (!m.fresh) return panels.switchTo({ kind: "details", id: m.initial.id, visits: false });
    }
    if (
      m.kind === "picker" ||
      (m.kind === "item" &&
        m.initial.date &&
        m.initial.kind !== "block" &&
        ["activity", "food"].includes(m.initial.category))
    ) {
      panels.visit({ ...m, travelerId, fromAgenda: tab === "agenda" });
      return;
    }
    open(m);
  };
  function openJourney(journey?: Journey, day = workingDay, time?: string, route?: Route) {
    workspace.closeDrawer();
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
    if (item) show({ kind: "item", initial: item, fresh: false, base: trip });
  };
  const add = (date: string | null, time?: string, category: Category = "activity", blockId?: string) =>
    show({
      kind: date && category === "activity" && !blockId ? "picker" : "item",
      initial: { ...blankItem(date, time || null, category), blockId },
      fresh: true,
      base: trip,
    });

  return { openStay, show, openJourney, edit, add };
}
