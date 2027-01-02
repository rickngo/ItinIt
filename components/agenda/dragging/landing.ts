import {
  addDays,
  type AgendaItem,
  asId,
  crossesZones,
  dateOf,
  daysBetween,
  duringTrip,
  type ItemId,
  type SeparatePlans,
  timeMinutes,
  minuteTime,
  type VisitId,
} from "@/lib/model";
import type { DraggedId } from "../agendaDrag";
import type { AgendaPlan } from "../useAgendaPlan";

export type DropTarget = {
  day: string;
  minute?: number;
  parentId?: VisitId;
  sourceId?: DraggedId;
  strip?: "stay" | "idea";
};

export type Dragged = AgendaItem | SeparatePlans;
export const isSeparatePlans = (dragged: Dragged): dragged is SeparatePlans => "paths" in dragged;
export const staysPut = (dragged: Dragged) => isSeparatePlans(dragged) && crossesZones(dragged.time);

type Calendar = Pick<AgendaPlan, "canMove" | "dates" | "items" | "readOnly" | "selecting" | "trip">;

export function landingRules({ canMove, dates, items, readOnly, selecting, trip }: Calendar) {
  const isPlaceToStay = (id?: DraggedId) => trip.activities.some((a) => a.id === id && a.kind === "stay");
  const shownDay = (day: string) => dates.find((date) => date.day === day);

  function open({ day, minute }: DropTarget) {
    const { from = 0, until = Infinity } = shownDay(day) ?? {};
    return duringTrip(trip, day) && (minute === undefined || (minute >= from && minute < until));
  }

  return {
    isPlaceToStay,
    firstMinute: (day: string) => shownDay(day)?.from ?? 0,

    canLand(target: DropTarget, source?: Dragged, placeToStay?: boolean) {
      if (!canMove || readOnly || !open(target)) return false;
      if (source && isSeparatePlans(source))
        return target.minute !== undefined && !target.strip && !target.parentId;
      const timedOnly = source?.kind === "leg" || (source?.kind === "visit" && source.holds);
      if (timedOnly && (target.strip || target.parentId)) return false;
      const endsWithFlight = shownDay(target.day)?.until !== undefined;
      return (placeToStay ?? source?.kind === "stay")
        ? !target.parentId && target.strip !== "idea" && !endsWithFlight
        : target.strip !== "stay";
    },

    canStart: (target: DropTarget) =>
      !selecting &&
      !readOnly &&
      open(target) &&
      target.minute !== undefined &&
      !target.strip &&
      !target.parentId,

    placeOf(id: ItemId | DraggedId, target: DropTarget, night?: string) {
      const planned = items.find((item) => item.id === id);
      const isStay = planned ? planned.kind === "stay" : isPlaceToStay(asId(id));
      if (isStay ? target.strip === "idea" || target.parentId : target.strip === "stay") return;
      const day =
        isStay && night && planned?.date
          ? addDays(dateOf(target.day), -daysBetween(planned.date, night))
          : target.day;
      const minute =
        target.strip === "idea" || isStay
          ? undefined
          : (target.minute ?? (planned?.time ? timeMinutes(planned.time) : undefined));
      return { day, time: minute === undefined ? undefined : minuteTime(minute) };
    },
  };
}
