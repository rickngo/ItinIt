import {
  type ItemId,
  type TravelerId,
  type ActivityId,
  type VisitId,
  type PathId,
  addDays,
  agendaItem,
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
import { changing } from "./changing";
import { changingTravel } from "./changingTravel";
import { moveRange } from "./clocks";
import { applyItem } from "./items";
import { emptyParent, moveInside } from "./parents";
import { dropQuickItems, rememberConfirmation, removePlacement } from "./records";
import { preserveReservations } from "./stays";
import { sure } from "../sure";

export type Placement = {
  date: string;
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
  const clock = travelClock(t);
  const shifted = moveRange(v.time, date, time, zoneForClock(clock, date, time, zone));
  rememberConfirmation(v);
  moveInside(t, v.id, v.time, shifted);
  v.time = shifted;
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
  const { end } = separatePlans.time;
  return Date.parse(usual.end.instant) > Date.parse(end.instant)
    ? clockFields({ ...usual, end }).endTime
    : null;
}

const rowOf = <T extends { id: string }>(rows: T[], id: string) => sure(rows.find((row) => row.id === id));

export function moveItem(trip: Trip, id: ItemId, to: Placement): Trip {
  const { date, time, parentId, pathId, travelerId } = to;
  const visit = trip.visits.find((v) => v.id === id);
  const leg = timedLegs(trip).find((l) => l.id === id);
  const stay = trip.stays.find((s) => s.id === id);
  const activity = trip.activities.find((a) => a.id === id);
  if (pathId && (!time || parentId || visit?.holds || leg || stay || activity?.kind === "stay"))
    throw Error("Only timed visits can be placed on a group path.");
  if (visit && time) return changing(trip, (t) => moveVisit(t, rowOf(t.visits, id), date, time, to));
  if (leg) return changingTravel(trip, (t) => moveLeg(rowOf(timedLegs(t), id), to));
  if (visit?.holds) throw Error("Drop a parent activity onto a time on the agenda.");
  if (stay) return changing(trip, (t) => moveStay(rowOf(t.stays, id), date));
  const item = activity ? libraryItem(activity) : agendaItem(trip, id);
  if (item?.kind !== "activity" && item?.kind !== "visit" && item?.kind !== "idea")
    throw Error("This activity is no longer available.");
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
      pathId,
    },
    travelerId,
  );
}

export function startItem(trip: Trip, id: ItemId, time: string, share = false): Trip {
  const item = agendaItem(trip, id);
  if (item?.kind === "leg") throw Error("Change the times of transport in its own details.");
  if (item?.kind !== "visit") throw Error("This plan is no longer available.");
  if (!item.holds) return applyItem(trip, { ...item, time }, undefined, share);
  return changing(trip, (t) => {
    const visit = rowOf(t.visits, id);
    rememberConfirmation(visit);
    const zone = zoneForClock(travelClock(t), item.date, time, item.agendaZone);
    visit.time = makeRange(item.date, time, item.endTime, zone);
  });
}

export const keepQuickItem = (trip: Trip, activityId: ActivityId): Trip =>
  changing(trip, (t) => {
    delete rowOf(t.activities, activityId).itineraryOnly;
  });

const isPlanned = ({ dayIdeas, stays, visits }: Trip, id: string) =>
  dayIdeas.some((idea) => idea.activityId === id) ||
  stays.some((stay) => stay.options.some((option) => option.activityId === id)) ||
  visits.some(({ plan }) =>
    plan.kind === "choice" ? plan.candidateActivityIds.some((each) => each === id) : plan.activityId === id,
  );

export const deleteItem = (trip: Trip, id: ItemId): Trip =>
  changing(trip, (t) => {
    const visit = t.visits.find((v) => v.id === id);
    if (visit) emptyParent(t, id, visit.time);
    if (t.activities.some((a) => a.id === id)) {
      if (isPlanned(t, id))
        throw Error("Remove its planned visits and suggestions before deleting this activity.");
      t.activities = t.activities.filter((a) => a.id !== id);
    } else {
      removePlacement(t, id);
      dropQuickItems(t);
    }
  });
