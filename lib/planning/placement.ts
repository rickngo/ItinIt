import {
  asId,
  type ItemId,
  type TravelerId,
  type ActivityId,
  type VisitId,
  type PathId,
  addDays,
  agendaItems,
  clockFields,
  daysBetween,
  type Stay,
  libraryItem,
  makeRange,
  type TimedLeg,
  timedLegs,
  type TimedVisit,
  travelClock,
  type Trip,
  zoneForClock,
} from "../model";
import { setVisitPath, shareOutside, shareVisit } from "./attendance";
import { finishTravelEdit, moveRange } from "./clocks";
import { applyItem } from "./items";
import { emptyParent, moveInside } from "./parents";
import { dropQuickItems, rememberConfirmation, removePlacement } from "./records";
import { preserveReservations } from "./stays";
import { sure } from "../sure";

export type Placement = {
  date: string;
  /** Which of the two, on a date that comes twice. */
  zone?: string;
  time?: string;
  parentId?: VisitId;
  pathId?: PathId;
  travelerId?: TravelerId;
  share?: boolean;
};

function moveVisit(
  t: Trip,
  v: TimedVisit,
  date: string,
  time: string,
  { parentId, pathId, share, zone }: Placement,
) {
  if (v.holds && parentId) throw Error("Move a parent activity to the main agenda.");
  const clock = travelClock(t, undefined, new Set([v.id]));
  const shifted = moveRange(v.time, date, time, zoneForClock(clock, date, time, zone));
  rememberConfirmation(v);
  if (v.holds) moveInside(t, v.id, v.time, shifted);
  v.time = shifted;
  if (v.holds) return;
  if (parentId) v.parentId = parentId;
  else delete v.parentId;
  if (share && parentId) shareVisit(v);
  else if (share) shareOutside(t, v.id);
  if (!pathId && !parentId) return;
  if (parentId && v.pathId)
    throw Error("Share this visit with everyone before adding it to a parent activity.");
  setVisitPath(t, v, pathId);
  delete v.attendance;
}

function moveLeg(leg: TimedLeg, { date, time, parentId }: Placement) {
  if (parentId || !time) throw Error("Move transport to the main agenda.");
  rememberConfirmation(leg);
  leg.time = moveRange(leg.time, date, time, leg.time.start.zone);
}

function moveStay(stay: Stay, date: string) {
  const nights = daysBetween(stay.checkIn, stay.checkOut);
  preserveReservations(stay, stay);
  stay.checkIn = date;
  stay.checkOut = addDays(date, nights);
}

function endWithin(trip: Trip, { date, time, pathId, zone }: Placement) {
  const separatePlans = pathId && trip.separatePlans.find((s) => s.paths.some((p) => p.id === pathId));
  if (!separatePlans || !time) return null;
  const usual = makeRange(date, time, null, zoneForClock(travelClock(trip), date, time, zone));
  return Date.parse(usual.end.instant) > Date.parse(separatePlans.time.end.instant)
    ? clockFields(separatePlans.time).endTime
    : null;
}

export function moveItem(trip: Trip, id: ItemId, to: Placement): Trip {
  const { date, time, parentId, pathId, travelerId } = to;
  const t = structuredClone(trip);
  const visit = t.visits.find((v) => v.id === id);
  const leg = timedLegs(t).find((l) => l.id === id);
  const stay = t.stays.find((s) => s.id === id);
  const activity = t.activities.find((a) => a.id === id);
  if (pathId && (!time || parentId || visit?.holds || leg || stay || activity?.kind === "stay"))
    throw Error("Only timed visits can be placed on a group path.");
  if (visit && time) {
    moveVisit(t, visit, date, time, to);
    finishTravelEdit(trip, t);
    return t;
  }
  if (leg) {
    moveLeg(leg, to);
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
  if (!item || item.kind === "leg") throw Error("This activity is no longer available.");
  if (visit && (visit.bookings.length || visit.plan.kind === "choice" || visit.notes))
    throw Error(
      "Use the visit editor to change the placement of a booked visit or a visit with notes or options.",
    );
  return applyItem(
    trip,
    {
      ...item,
      date,
      agendaZone: to.zone,
      time: time || null,
      endTime: item.suggestedDuration === undefined ? endWithin(trip, to) : null,
      notes: item.kind === "activity" ? "" : item.notes,
      parentId,
      pathId: pathId ?? ("pathId" in item ? item.pathId : undefined),
    },
    travelerId,
  );
}

export function startItem(trip: Trip, id: ItemId, time: string): Trip {
  const item = agendaItems(trip).find((i) => i.id === id);
  if (item?.kind === "leg") throw Error("Change the times of transport in its own details.");
  if (item?.kind !== "visit") throw Error("This plan is no longer available.");
  if (!item.holds) return applyItem(trip, { ...item, time });
  const t = structuredClone(trip);
  const visit = sure(t.visits.find((v) => v.id === id));
  rememberConfirmation(visit);
  const zone = zoneForClock(travelClock(t), item.date, time, item.agendaZone);
  visit.time = makeRange(item.date, time, item.endTime, zone);
  finishTravelEdit(trip, t);
  return t;
}

export function keepQuickItem(trip: Trip, activityId: ActivityId): Trip {
  const t = structuredClone(trip);
  delete sure(t.activities.find((a) => a.id === activityId)).itineraryOnly;
  return t;
}

export function deleteItem(trip: Trip, item: ItemId) {
  const t = structuredClone(trip);
  const id = asId(item);
  const parent = t.visits.find((v) => v.id === id && v.holds);
  if (parent) emptyParent(t, id, parent.time);
  if (t.activities.some((a) => a.id === id)) {
    if (
      t.dayIdeas.some((i) => i.activityId === id) ||
      t.stays.some((s) => s.options.some((o) => o.activityId === id)) ||
      t.visits.some((v) =>
        v.plan.kind === "choice" ? v.plan.candidateActivityIds.includes(id) : v.plan.activityId === id,
      )
    )
      throw Error("Remove its planned visits and suggestions before deleting this activity.");
    t.activities = t.activities.filter((a) => a.id !== id);
  } else {
    removePlacement(t, id);
    dropQuickItems(t);
  }
  finishTravelEdit(trip, t);
  return t;
}
