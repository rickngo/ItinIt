import { placementPreview } from "../agenda/agendaPreview";
import { isPlacedActivity, transportFor } from "@/lib/model";
import type { AgendaProps } from "../agenda/agendaProps";
import type { Planner } from "./usePlanner";

type Draft = Parameters<NonNullable<AgendaProps["onAddDraft"]>>;

function openPending(
  { travelerId, trip }: Planner["view"],
  { openTransport }: Planner["openers"],
  [, day, time, transportId]: Draft,
) {
  const transport = transportFor(trip, travelerId).find(
    (j) => j.id === transportId && j.legs.some((l) => l.pending),
  );
  const legId = transport?.legs.find((leg) => leg.pending)?.id;
  if (transport) openTransport(transport, legId, time ? { day, time } : undefined);
}

export function planActions(
  view: Planner["view"],
  openers: Planner["openers"],
  changes: Planner["changes"],
): Partial<AgendaProps> {
  const { items, trip: base } = view;
  const { addOptions, addStay, addTransport, edit, planSeparately, show } = openers;
  const { addQuick, keepQuick, move, movePlans, resize, resizePlans } = changes;
  return {
    onTransport: (day, time, from, to) => addTransport(day, time, { from, to }),
    onAddDraft: (...draft) => {
      const [kind, day, time, transportId] = draft;
      if (kind === "separatePlans") show({ kind, slot: { day, time }, base });
      else if (transportId) openPending(view, openers, draft);
      else addTransport(day, time);
    },
    onEditSeparatePlans: (separatePlansId) =>
      show({ kind: "separatePlans", separatePlansId, mode: "edit", base }),
    onResizeSeparatePlans: resizePlans,
    previewPlacement: placementPreview,
    onMoveSeparatePlans: movePlans,
    onEdit: edit,
    onAddStay: addStay,
    onQuick: addQuick,
    onMove: move,
    onResize: (id, end) => void resize(id, { end }),
    onResizeStart: (id, start) => void resize(id, { start }),
    onPlanSeparately: (id) => planSeparately(id),
    onAddOptions: addOptions,
    onKeepQuick: (id) => {
      const item = items.find((row) => row.id === id);
      if (item && isPlacedActivity(item)) void keepQuick(item);
    },
  };
}

export function viewActions(
  { jump, tab, workingDay, workspace }: Planner["page"],
  agenda: Planner["agenda"],
): Partial<AgendaProps> {
  return {
    onAnytime: () => agenda.change({ anytime: !agenda.anytime }),
    onStays: () => agenda.change({ closedStays: !agenda.closedStays }),
    onEarlier: () => agenda.change({ openEarlier: !agenda.openEarlier }),
    onCloseWay: (way) => agenda.change({ closedWays: [...(agenda.closedWays ?? []), way] }),
    onOpenDay: (day) => {
      agenda.change({ phoneView: "One day" });
      jump(day);
    },
    onVisibleDay: (day) => {
      if (tab === "agenda" && day !== workingDay && agenda.dates.some((shown) => shown.day === day))
        workspace.focus(day);
    },
  };
}
