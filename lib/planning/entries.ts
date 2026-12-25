import {
  addDays,
  agendaItems,
  clockFields,
  daysBetween,
  type HotelStay,
  libraryItem,
  makeRange,
  stayOptions,
  type TimedVisit,
  travelClock,
  type Trip,
  visitPath,
  zoneForClock,
} from "../model";
import { setVisitPath, shareOutside, shareVisit } from "./attendance";
import { finishTravelEdit, moveRange } from "./clocks";
import { applyItem } from "./items";
import { emptyParent, moveInside } from "./parents";
import { dropQuickItems, rememberConfirmation, removePlacement } from "./records";
import { preserveReservations } from "./stays";

export type Placement = {
  date: string;
  time?: string;
  parentId?: string;
  pathId?: string;
  travelerId?: string;
  share?: boolean;
};

function moveVisit(
  t: Trip,
  v: TimedVisit,
  date: string,
  time: string,
  { parentId, pathId, share }: Placement,
) {
  if (v.route && parentId) throw Error("Move transport to the main agenda.");
  if (v.holds && parentId) throw Error("Move a parent activity to the main agenda.");
  const clock = travelClock(t, undefined, new Set([v.id]));
  const shifted = moveRange(v.time, date, time, v.time.start.localZone ?? zoneForClock(clock, date, time));
  if (v.flightTime) shifted.end.zone = v.time.end.zone;
  rememberConfirmation(v);
  if (v.holds) moveInside(t, v.id, v.time, shifted);
  v.time = shifted;
  if (v.holds) return;
  if (parentId) v.parentId = parentId;
  else delete v.parentId;
  if (share && parentId) shareVisit(t, v);
  else if (share) shareOutside(t, v.id);
  if (!pathId && !parentId) return;
  if (parentId && visitPath(t, v.id))
    throw Error("Share this visit with everyone before adding it to a parent activity.");
  setVisitPath(t, v.id, pathId ?? null);
  delete v.attendance;
}

function moveStay(stay: HotelStay, date: string) {
  const nights = daysBetween(stay.checkIn, stay.checkOut);
  preserveReservations(stay, stay);
  stay.checkIn = date;
  stay.checkOut = addDays(date, nights);
}

function endWithin(trip: Trip, { date, time, pathId }: Placement) {
  const split = pathId && trip.splits.find((s) => s.paths.some((p) => p.id === pathId));
  if (!split || !time) return null;
  const usual = makeRange(date, time, null, zoneForClock(travelClock(trip), date, time));
  return Date.parse(usual.end.instant) > Date.parse(split.time.end.instant)
    ? clockFields(split.time).endTime
    : null;
}

export function moveEntry(trip: Trip, id: string, to: Placement): Trip {
  const { date, time, parentId, pathId, travelerId } = to;
  const t = structuredClone(trip);
  const visit = t.visits.find((v) => v.id === id);
  const stay = t.stays.find((s) => s.id === id);
  const activity = t.activities.find((a) => a.id === id);
  if (pathId && (!time || parentId || visit?.holds || stay || activity?.kind === "hotel"))
    throw Error("Only timed visits can be placed on a group path.");
  if (visit && time) {
    moveVisit(t, visit, date, time, to);
    finishTravelEdit(trip, t);
    return t;
  }
  if (visit?.holds) throw Error("Drop a parent activity onto a time on the agenda.");
  if (stay) {
    moveStay(stay, date);
    finishTravelEdit(trip, t);
    return t;
  }
  const item = activity ? libraryItem(t, activity) : agendaItems(t).find((i) => i.id === id);
  if (!item) throw Error("This activity is no longer available.");
  if (visit && (visit.bookings.length || visit.plan.kind === "choice" || visit.notes || visit.route))
    throw Error(
      "Use the visit editor to change the placement of a booked visit or a visit with notes or options.",
    );
  return applyItem(
    trip,
    {
      ...item,
      date,
      time: time || null,
      endTime: item.suggestedDuration === undefined ? endWithin(trip, to) : null,
      notes: item.kind === "activity" ? "" : item.notes,
      parentId,
      pathId: pathId ?? ("pathId" in item ? item.pathId : undefined),
    },
    travelerId,
  );
}

export function startEntry(trip: Trip, id: string, time: string): Trip {
  const item = agendaItems(trip).find((i) => i.id === id);
  if (item?.kind !== "visit") throw Error("This plan is no longer available.");
  if (item.departure) throw Error("Change the times of transport in its journey.");
  if (!item.holds) return applyItem(trip, { ...item, time });
  const t = structuredClone(trip);
  const visit = t.visits.find((v) => v.id === id)!;
  rememberConfirmation(visit);
  visit.time = makeRange(item.date, time, item.endTime, zoneForClock(travelClock(t), item.date, time));
  finishTravelEdit(trip, t);
  return t;
}

export function keepQuickItem(trip: Trip, activityId: string): Trip {
  const t = structuredClone(trip);
  delete t.activities.find((a) => a.id === activityId)!.itineraryOnly;
  return t;
}

export function deleteEntry(trip: Trip, id: string) {
  const t = structuredClone(trip);
  const parent = t.visits.find((v) => v.id === id && v.holds);
  if (parent) emptyParent(t, id, parent.time);
  if (t.activities.some((a) => a.id === id)) {
    if (
      t.dayIdeas.some((i) => i.activityId === id) ||
      t.journeys.some((j) => j.legs.some((l) => l.pending?.activityId === id)) ||
      t.stays.some((s) => stayOptions(s).some((o) => o.activityId === id)) ||
      t.visits.some((v) =>
        v.plan.kind === "choice" ? v.plan.candidateActivityIds.includes(id) : v.plan.activityId === id,
      )
    )
      throw Error("Remove its planned visits and suggestions before deleting this activity.");
    t.activities = t.activities.filter((a) => a.id !== id);
  } else {
    removePlacement(t, id);
    setVisitPath(t, id, null);
    dropQuickItems(t);
  }
  finishTravelEdit(trip, t);
  return t;
}
