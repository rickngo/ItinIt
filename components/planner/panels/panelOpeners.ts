import {
  dateOf,
  type ItemDraft,
  type AgendaItem,
  type Route,
  type Transport,
  libraryItem,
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
  travelerId: string;
  planningFor: { id: string };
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
  const addStay = (day: string, placeToStay?: string, guests?: string[]) =>
    openWindow({
      ...editorOf({
        ...blankItem(day, null, "stay"),
        activityId: placeToStay,
        title: trip.activities.find((a) => a.id === placeToStay)?.name ?? "",
      }),
      travelerId: guests?.[0] ?? travelerId,
      guests,
    });
  const compareStays = (day: string, stayCandidates: string[]) =>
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
    legId?: string,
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
  const edit = (id: string, day?: string) => {
    const transport = trip.transport.find((j) => j.legs.some((l) => l.id === id));
    if (transport) return openTransport(transport, id, undefined, day);
    const activity = trip.activities.find((a) => a.id === id);
    const item = activity ? libraryItem(trip, activity) : items.find((i) => i.id === id);
    if (!item) return;
    ready();
    if (activity) return panels.switchTo({ kind: "details", id, visits: false });
    const clicked = day ? { day, itemDate: item.date } : undefined;
    panels.switchTo({ kind: item.kind === "stay" ? "stay" : "placed", id, clicked });
  };
  const reopen = (id: string) => {
    const transport = trip.transport.find((j) => j.id === id);
    if (transport) openTransport(transport);
    else edit(id);
  };
  const planSeparately = (id: string, mode: PlanMode = "new") => {
    const time = trip.visits.find((visit) => visit.id === id)?.time;
    const period = time && trip.separatePlans.find((plans) => timeOverlaps(plans.time, time));
    show({ kind: "separatePlans", base: trip, fromVisit: id, mode, separatePlansId: period?.id });
  };
  const addOptions = (id: string) => {
    ready();
    panels.switchTo({ kind: "placed", id, open: "options" });
  };
  const adjust = (visit: ItemDraft) => {
    if (items.some((item) => item.id === visit.id))
      panels.switchTo({ kind: "placed", id: visit.id, open: "when", unsaved: visit });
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
