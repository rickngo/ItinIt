import { dateRange, stayWord } from "../accommodation";
import {
  agendaItems,
  attendees,
  formatDate,
  formatTime,
  type HotelStay,
  journeysFor,
  localEndpoint,
  pathFor,
  type TimedVisit,
  transportLeg,
  type Traveler,
  type Trip,
} from "../model";
import { assignVisit, shareVisit } from "./attendance";
import { mergeRecords } from "./merging";

export function addTravelers(trip: Trip, people: Traveler[]) {
  const t = structuredClone(trip);
  for (const person of people) {
    if (
      !person.name.trim() ||
      t.travelers.some((row) => row.name.toLowerCase() === person.name.trim().toLowerCase())
    )
      throw Error("Give each traveler a distinct name.");
    t.travelers.push({ ...person, name: person.name.trim() });
    for (const split of t.splits) split.paths[0]!.travelerIds.push(person.id);
  }
  return t;
}

export function travelerPlans(trip: Trip, id: string) {
  const items = new Map(agendaItems(trip).map((item) => [item.id, item]));
  const names = new Map(trip.activities.map((a) => [a.id, a.name]));
  const rows: { id: string; label: string; zone?: string; exclusive: boolean; bookings: string[] }[] = [];
  const booked = (bookings: (TimedVisit | HotelStay)["bookings"]) =>
    bookings.map((b) => [names.get(b.activityId), b.reference].filter(Boolean).join(" · "));
  for (const visit of trip.visits) {
    const people = attendees(trip, visit);
    if (!people.includes(id)) continue;
    const { date, time, zone } = localEndpoint(visit.time.start);
    rows.push({
      id: visit.id,
      label: [items.get(visit.id)!.title, formatDate(date), formatTime(time)].join(" · "),
      exclusive: !!visit.pathId && people.length === 1,
      zone,
      bookings: booked(visit.bookings),
    });
  }
  for (const stay of trip.stays) {
    if (stay.travelerIds && !stay.travelerIds.includes(id)) continue;
    const hotels = stay.options.map((o) => names.get(o.activityId)).join(" / ");
    rows.push({
      id: stay.id,
      label: hotels + " · " + dateRange(stay),
      exclusive: stay.travelerIds?.length === 1,
      bookings: booked(stay.bookings),
    });
  }
  for (const { legs } of journeysFor(trip, id))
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
      label: stayWord(night.status) + " · " + formatDate(night.day),
      exclusive: true,
      bookings: [],
    });
  return rows;
}

export function deleteTraveler(base: Trip, id: string, confirmed: boolean, linkedIds: string[]) {
  if (!base.travelers.some((r) => r.id === id)) throw Error("This traveler is no longer on the trip.");
  if (linkedIds.includes(id)) throw Error("Unlink this traveler first.");
  const plans = travelerPlans(base, id);
  if (!confirmed && plans.some((p) => p.bookings.length))
    throw Error("Review the confirmed bookings before deleting this traveler.");
  const remove = new Set(plans.filter((p) => p.exclusive).map((p) => p.id));
  const without = (ids: string[]) => ids.filter((person) => person !== id);
  const next = structuredClone(base);
  next.travelers = next.travelers.filter((t) => t.id !== id);
  next.visits = next.visits.filter((v) => !remove.has(v.id));
  next.nightOverrides = next.nightOverrides.filter((n) => n.travelerId !== id);
  next.stays = next.stays.filter((s) => !remove.has(s.id));
  for (const stay of next.stays) if (stay.travelerIds) stay.travelerIds = without(stay.travelerIds);
  for (const journey of next.journeys) {
    journey.legs = journey.legs.filter((l) => !remove.has(l.id));
    for (const leg of journey.legs) if (leg.travelerIds) leg.travelerIds = without(leg.travelerIds);
  }
  next.journeys = next.journeys.filter((j) => j.legs.length);

  for (const split of [...next.splits]) {
    const paths = split.paths;
    const emptied = paths.find((p) => p.travelerIds.length === 1 && p.travelerIds[0] === id);
    split.paths = paths.filter((p) => p !== emptied);
    for (const path of split.paths) {
      path.travelerIds = without(path.travelerIds);
    }
    const visits = next.visits.filter((v) => paths.some((p) => p.id === v.pathId));
    const remaining = (v: TimedVisit) => without(attendees(base, v));
    const rebuilding = split.paths.length === 1;
    if (rebuilding) {
      const subset = visits.map(remaining).find((ids) => ids.length && ids.length < next.travelers.length);
      if (subset) {
        split.paths[0]!.travelerIds = split.paths[0]!.travelerIds.filter((i) => !subset.includes(i));
        split.paths.push({ ...emptied!, travelerIds: subset });
      } else {
        visits.forEach(shareVisit);
        next.splits = next.splits.filter((s) => s !== split);
        continue;
      }
    }
    for (const v of visits) {
      if (!rebuilding && v.pathId !== emptied?.id) {
        if (v.attendance) {
          v.attendance.include = without(v.attendance.include);
          v.attendance.exclude = without(v.attendance.exclude);
          if (!v.attendance.include.length && !v.attendance.exclude.length && !v.attendance.crossing)
            delete v.attendance;
        }
        continue;
      }
      const people = remaining(v);
      const host =
        split.paths.find((p) => p.id === v.pathId && p.travelerIds.some((i) => people.includes(i))) ??
        pathFor(split, people[0]!)!;
      assignVisit(next, v, split, host, people, !!v.attendance?.crossing, v.attendance?.include);
    }
  }
  return mergeRecords(base, next, base);
}
