import { asId, type AnyId } from "@/lib/model";
import { type Dragged, type DropTarget, isSeparatePlans } from "./useAgendaDrag";
import { sure } from "@/lib/sure";

export type Lifted = { id: AnyId; kind: "plan" | "activity" | "transport"; stay: boolean; plan?: Dragged };

type Place = { list: boolean; planningStart: number; timeAtY: (column: Element, y: number) => number };

function nearestGap(day: Element, y: number) {
  let nearest: { minute: number; away: number } | undefined;
  for (const gap of day.querySelectorAll<HTMLElement>(".ag-gap")) {
    const { top, bottom } = gap.getBoundingClientRect();
    const away = Math.max(top - y, y - bottom, 0);
    if (!nearest || away < nearest.away) nearest = { minute: Number(gap.dataset.minute), away };
  }
  return nearest?.minute;
}

export function touchTarget(
  { id, kind, stay, plan }: Lifted,
  { x, y, offset }: { x: number; y: number; offset: number },
  { list, planningStart, timeAtY }: Place,
): DropTarget | undefined {
  const under = document.elementFromPoint(x, y);
  const strip = under?.closest<HTMLElement>("[data-ag-strip]");
  const column = under?.closest<HTMLElement>("[data-ag-day]");
  const day = strip?.dataset.agStripDay ?? column?.dataset.agDay;
  if (!day) return;
  const transport = kind === "transport";
  if (transport && strip) return;
  const sourceId = transport ? undefined : id;
  if (stay) return { day, strip: "stay", sourceId };
  if (strip) return { day, strip: strip.dataset.agStrip as DropTarget["strip"], sourceId };
  const minute = list ? (nearestGap(sure(column), y) ?? planningStart) : timeAtY(sure(column), y - offset);
  const region =
    transport || (plan && (isSeparatePlans(plan) || (plan.kind === "visit" && plan.holds)))
      ? undefined
      : under?.closest<HTMLElement>(".ag-region")?.dataset.agItem;
  const parentId = region ? asId(region) : undefined;
  if (parentId && under?.closest(".ag-suggestions")) return { day, parentId, sourceId };
  return { day, minute, parentId, sourceId };
}
