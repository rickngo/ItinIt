import {
  isPlacedActivity,
  type PlacedActivity,
  type TransportId,
  type ItemId,
  type TravelerId,
  type ActivityId,
  type LegId,
  dateOf,
  type ItemDraft,
  type AgendaItem,
  type Route,
  type Transport,
  timeOverlaps,
  type Trip,
} from "@/lib/model";
import type { Selection } from "../../selection/selection";
import { placeLeg, savedLegs } from "../../transport/transportDraft";
import type { PlanMode } from "../../travelers/separatePlansDraft";
import { blankItem } from "../../ui/items";
import type { Overlay } from "../dialogs/overlay";
import type { PlannerTab } from "../usePage";
import type { AddWindows } from "./useAddWindows";
import { useVisitPanels, type VisitEditor } from "./useVisitPanels";

export function panelOpeners({
  trip,
  items,
  tab,
  travelerId,
  planningFor,
  workingDay,
  group,
  panels,
  addWindows,
  open,
  setNotice,
  setResult,
}: {
  trip: Trip;
  items: AgendaItem[];
  tab: PlannerTab;
  travelerId: TravelerId;
  planningFor: { id: TravelerId };
  workingDay: string;
  group: Selection;
  panels: ReturnType<typeof useVisitPanels>;
  addWindows: AddWindows;
  open: (overlay: Overlay) => void;
  setNotice: (text: string) => void;
  setResult: (text: string) => void;
}) {
  function ready() {
    if (group.active) group.cancel();
    setNotice("");
  }
  function openDraft(editor: VisitEditor) {
    ready();
    panels.visit(editor);
  }
  function openWindow(editor: VisitEditor) {
    if (panels.draftOf(editor)) return openDraft(editor);
    ready();
    addWindows.open(editor);
  }
  const editorOf = (initial: ItemDraft): VisitEditor => ({
    kind: "item",
    base: trip,
    fresh: true,
    initial,
    travelerId,
    fromAgenda: tab === "agenda",
  });
  const addStay = (day: string, placeToStay?: ActivityId, guests?: TravelerId[]) =>
    openWindow({
      ...editorOf({
        ...blankItem(day, null, "stay"),
        activityId: placeToStay,
        title: trip.activities.find((a) => a.id === placeToStay)?.name ?? "",
      }),
      travelerId: guests?.[0] ?? travelerId,
      guests,
    });
  const compareStays = (day: string, stayCandidates: ActivityId[]) =>
    openDraft({ ...editorOf(blankItem(day, null, "stay")), stayCandidates, dirty: true });
  const addPlaceToStay = () => openWindow(editorOf(blankItem(null, null, "stay")));
  const show = (m: Overlay | VisitEditor) => {
    if (m.kind === "item") return openDraft({ ...m, travelerId, fromAgenda: tab === "agenda" });
    ready();
    if (m.kind === "separatePlans" && !trip.travelers.length && (!m.mode || m.mode === "new"))
      return open({ kind: "travelers" });
    open(m);
  };
  function openTransport(
    transport: Transport,
    legId?: LegId,
    drop?: { day: string; time: string },
    day?: string,
  ) {
    ready();
    const target = {
      kind: "transport" as const,
      id: transport.id,
      legId,
      clicked: day ? { day } : undefined,
    };
    if (!drop) return panels.switchTo(target);
    const legs = savedLegs(trip, transport, travelerId).map((leg) =>
      leg.id === legId ? placeLeg(leg, dateOf(drop.day), drop.time) : leg,
    );
    panels.switchTo({ ...target, open: "when", unsaved: legs, base: trip });
  }
  function addTransport(day = workingDay, time?: string, route?: Route) {
    setResult("");
    openWindow({
      ...editorOf({ ...blankItem(day, time ?? null, "transport"), route }),
      travelerId: planningFor.id,
    });
  }
  const edit = (id: ItemId, day?: string) => {
    for (const transport of trip.transport) {
      const leg = transport.legs.find((l) => l.id === id);
      if (leg) return openTransport(transport, leg.id, undefined, day);
    }
    const activity = trip.activities.find((a) => a.id === id);
    const item = items.find((i) => i.id === id);
    if (activity || item) ready();
    if (activity) return panels.switchTo({ kind: "details", id: activity.id, visits: false });
    if (!item || item.kind === "leg") return;
    const clicked = day ? { day, itemDate: item.date } : undefined;
    if (item.kind === "stay") panels.switchTo({ kind: "stay", id: item.id, clicked });
    else panels.switchTo({ kind: "placed", id: item.id, clicked });
  };
  const reopen = (id: ItemId | TransportId) => {
    const transport = trip.transport.find((j) => j.id === id);
    if (transport) openTransport(transport);
    else edit(id as ItemId);
  };
  const planSeparately = (id: PlacedActivity["id"], mode: PlanMode = "new") => {
    const time = trip.visits.find((visit) => visit.id === id)?.time;
    const period = time && trip.separatePlans.find((plans) => timeOverlaps(plans.time, time));
    show({ kind: "separatePlans", base: trip, fromVisit: id, mode, separatePlansId: period?.id });
  };
  const addOptions = (id: PlacedActivity["id"]) => {
    ready();
    panels.switchTo({ kind: "placed", id, open: "options" });
  };
  const adjust = (visit: ItemDraft) => {
    const placed = items.filter(isPlacedActivity).find((item) => item.id === visit.id);
    if (placed) panels.switchTo({ kind: "placed", id: placed.id, open: "when", unsaved: visit });
    else show({ kind: "item", initial: visit, fresh: true, base: trip, open: "when" });
  };

  return {
    addStay,
    compareStays,
    show,
    openDraft,
    openTransport,
    addTransport,
    edit,
    reopen,
    planSeparately,
    addOptions,
    adjust,
    addPlaceToStay,
  };
}
