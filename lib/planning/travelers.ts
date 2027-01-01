import { dateRange } from "../stays";
import {
  type TravelerId,
  byId,
  agendaItems,
  attendees,
  formatDate,
  formatTime,
  ideaPeople,
  type Stay,
  transportFor,
  localEndpoint,
  pathFor,
  type TimedVisit,
  transportLeg,
  type Traveler,
  type Trip,
} from "../model";
import { assignVisit, setAttendance, shareVisit } from "./attendance";
import { mergeRecords } from "./merging";
import { dropQuickItems } from "./records";
import { firstOf, sure } from "../sure";

export function addTravelers(trip: Trip, people: Traveler[]) {
  const t = structuredClone(trip);
  for (const person of people) {
    if (
      !person.name.trim() ||
      t.travelers.some((row) => row.name.toLowerCase() === person.name.trim().toLowerCase())
    )
      throw Error("Give each traveler a distinct name.");
    t.travelers.push({ ...person, name: person.name.trim() });
    for (const separatePlans of t.separatePlans) firstOf(separatePlans.paths).travelerIds.push(person.id);
  }
  return t;
}

export function travelerPlans(trip: Trip, id: TravelerId) {
  const items = byId(agendaItems(trip));
  const names = new Map(trip.activities.map((a) => [a.id, a.name]));
  const rows: { id: string; label: string; zone?: string; exclusive: boolean; bookings: string[] }[] = [];
  const booked = (bookings: (TimedVisit | Stay)["bookings"]) =>
    bookings.map((b) => [names.get(b.activityId), b.reference].filter(Boolean).join(" · "));
  for (const visit of trip.visits) {
    const people = attendees(trip, visit);
    if (!people.includes(id)) continue;
    const { date, time, zone } = localEndpoint(visit.time.start);
    rows.push({
      id: visit.id,
      label: [sure(items.get(visit.id)).title, formatDate(date), formatTime(time)].join(" · "),
      exclusive: !!visit.pathId && people.length === 1,
      zone,
      bookings: booked(visit.bookings),
    });
  }
  for (const idea of trip.dayIdeas) {
    const people = ideaPeople(idea);
    if (!people?.includes(id)) continue;
    const { title, date } = sure(items.get(idea.id));
    rows.push({
      id: idea.id,
      label: [title, formatDate(sure(date)), "Anytime"].join(" · "),
      exclusive: people.length === 1,
      bookings: [],
    });
  }
  for (const stay of trip.stays) {
    if (stay.travelerIds && !stay.travelerIds.includes(id)) continue;
    const placesToStay = stay.options.map((o) => names.get(o.activityId)).join(" / ");
    rows.push({
      id: stay.id,
      label: placesToStay + " · " + dateRange(stay),
      exclusive: stay.travelerIds?.length === 1,
      bookings: booked(stay.bookings),
    });
  }
  for (const { legs } of transportFor(trip, id))
    for (const link of legs) {
      const { label, mode, date, departure, booking } = transportLeg(trip, link);
      const start = departure && localEndpoint(departure);
      rows.push({
        id: link.id,
        label: [label, formatDate(date), start ? formatTime(start.time) : "Untimed"].join(" · "),
        exclusive: link.travelerIds?.length === 1,
        zone: start?.zone,
        bookings: booking
          ? [
              start
                ? [mode.name, booking.reference].filter(Boolean).join(" · ")
                : booking.reference || "Confirmed ticket",
            ]
          : [],
      });
    }
  for (const night of trip.nightOverrides.filter((n) => n.travelerId === id))
    rows.push({
      id: night.id,
      label: night.status + " · " + formatDate(night.day),
      exclusive: true,
      bookings: [],
    });
  return rows;
}

export function deleteTraveler(base: Trip, id: TravelerId, confirmed: boolean, linkedIds: TravelerId[]) {
  if (!base.travelers.some((r) => r.id === id)) throw Error("This traveler is no longer on the trip.");
  if (linkedIds.includes(id)) throw Error("Unlink this traveler first.");
  const plans = travelerPlans(base, id);
  if (!confirmed && plans.some((p) => p.bookings.length))
    throw Error("Review the confirmed bookings before deleting this traveler.");
  const remove = new Set(plans.filter((p) => p.exclusive).map((p) => p.id));
  const without = (ids: TravelerId[]) => ids.filter((person) => person !== id);
  const next = structuredClone(base);
  next.travelers = next.travelers.filter((t) => t.id !== id);
  next.visits = next.visits.filter((v) => !remove.has(v.id));
  next.dayIdeas = next.dayIdeas.filter((i) => !remove.has(i.id));
  for (const { placement } of next.dayIdeas)
    if (placement.kind === "day" && placement.travelerIds)
      placement.travelerIds = without(placement.travelerIds);
  dropQuickItems(next);
  next.nightOverrides = next.nightOverrides.filter((n) => n.travelerId !== id);
  next.stays = next.stays.filter((s) => !remove.has(s.id));
  for (const stay of next.stays) if (stay.travelerIds) stay.travelerIds = without(stay.travelerIds);
  for (const transport of next.transport) {
    transport.legs = transport.legs.filter((l) => !remove.has(l.id));
    for (const leg of transport.legs) if (leg.travelerIds) leg.travelerIds = without(leg.travelerIds);
  }
  next.transport = next.transport.filter((j) => j.legs.length);

  for (const separatePlans of [...next.separatePlans]) {
    const paths = separatePlans.paths;
    const emptied = paths.find((p) => p.travelerIds.length === 1 && p.travelerIds[0] === id);
    separatePlans.paths = paths.filter((p) => p !== emptied);
    for (const path of separatePlans.paths) {
      path.travelerIds = without(path.travelerIds);
    }
    const visits = next.visits.filter((v) => paths.some((p) => p.id === v.pathId));
    const remaining = (v: TimedVisit) => without(attendees(base, v));
    const rebuilding = separatePlans.paths.length === 1;
    if (rebuilding) {
      const subset = visits.map(remaining).find((ids) => ids.length && ids.length < next.travelers.length);
      if (subset) {
        firstOf(separatePlans.paths).travelerIds = firstOf(separatePlans.paths).travelerIds.filter(
          (i) => !subset.includes(i),
        );
        separatePlans.paths.push({ ...sure(emptied), travelerIds: subset });
      } else {
        visits.forEach(shareVisit);
        next.separatePlans = next.separatePlans.filter((s) => s !== separatePlans);
        continue;
      }
    }
    for (const v of visits) {
      if (!rebuilding && v.pathId !== emptied?.id) {
        if (v.attendance) {
          const { include, exclude } = v.attendance;
          setAttendance(v, { ...v.attendance, include: without(include), exclude: without(exclude) });
        }
        continue;
      }
      const people = remaining(v);
      const host =
        separatePlans.paths.find((p) => p.id === v.pathId && p.travelerIds.some((i) => people.includes(i))) ??
        sure(pathFor(separatePlans, firstOf(people)));
      assignVisit(next, v, separatePlans, host, people, !!v.attendance?.crossing, v.attendance?.include);
    }
  }
  return mergeRecords(base, next, base);
}
