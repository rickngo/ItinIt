/** Adding and removing travelers. */
import { dateRange, stayWord } from "../accommodation";
import {
  agendaItems,
  attendees,
  formatDate,
  formatTime,
  type HotelStay,
  localEndpoint,
  passengers,
  pathFor,
  stayOptions,
  type TimedVisit,
  transportLeg,
  type Traveler,
  type Trip,
  visitPath,
} from "../model";
import { assignVisit } from "./attendance";
import { EditConflict, mergeRecords } from "./merging";
import { stable } from "./records";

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

// Snapshot participation before touching the roster. Ordinary shared plans also
// belong to future travelers. Only explicit assignments can become exclusive.
export function travelerPlans(trip: Trip, id: string) {
  const items = new Map(agendaItems(trip).map((item) => [item.id, item]));
  const names = new Map(trip.activities.map((a) => [a.id, a.name]));
  const rows: { id: string; label: string; zone?: string; exclusive: boolean; bookings: string[] }[] = [];
  function add(row: TimedVisit | HotelStay, label: string, exclusive: boolean, zone?: string) {
    rows.push({
      id: row.id,
      label,
      exclusive,
      zone,
      bookings: row.bookings.map((b) => [names.get(b.activityId), b.reference].filter(Boolean).join(" · ")),
    });
  }
  for (const visit of trip.visits) {
    const people = attendees(trip, visit);
    if (!people.includes(id)) continue;
    const item = items.get(visit.id)!;
    const title = visit.route ? visit.route.from + " → " + visit.route.to : item.title;
    const explicit = visitPath(trip, visit.id) || passengers(trip, visit.id);
    const { date, time, zone } = localEndpoint((item.kind === "visit" && item.departure) || visit.time.start);
    add(
      visit,
      [title, formatDate(date), formatTime(time)].join(" · "),
      !!explicit && people.length === 1,
      zone,
    );
  }
  for (const stay of trip.stays) {
    if (stay.travelerIds && !stay.travelerIds.includes(id)) continue;
    const label = stayOptions(stay)
      .map((o) => names.get(o.activityId))
      .join(" / ");
    add(stay, label + " · " + dateRange(stay), stay.travelerIds?.length === 1);
  }
  for (const journey of trip.journeys) {
    for (const leg of journey.legs) {
      if (!leg.pending || (leg.travelerIds && !leg.travelerIds.includes(id))) continue;
      const { label, date, booking } = transportLeg(trip, leg);
      rows.push({
        id: leg.id,
        label: label + " · " + formatDate(date) + " · Untimed",
        exclusive: leg.travelerIds?.length === 1,
        bookings: booking ? [booking.reference || "Confirmed ticket"] : [],
      });
    }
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

export function deleteTraveler(
  base: Trip,
  id: string,
  confirmed: boolean,
  linkedIds: string[],
  latest = base,
) {
  if (stable(base) !== stable(latest)) throw new EditConflict();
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
    // Leave pre-existing unstaffed, named paths alone.
    const emptied = paths.find((p) => p.travelerIds.length === 1 && p.travelerIds[0] === id);
    split.paths = paths.filter((p) => p !== emptied);
    for (const path of split.paths) {
      path.travelerIds = without(path.travelerIds);
      path.visitIds = path.visitIds.filter((v) => !remove.has(v));
    }
    const visits = next.visits.filter((v) => paths.some((p) => p.visitIds.includes(v.id)));
    const remaining = (v: TimedVisit) => without(attendees(base, v));
    const rebuilding = split.paths.length === 1;
    if (rebuilding) {
      // A remaining exception can still separate two people in the last group.
      // Reuse the vacated path for that subset so nobody gains another visit.
      const subset = visits.map(remaining).find((ids) => ids.length && ids.length < next.travelers.length);
      if (subset) {
        split.paths[0]!.travelerIds = split.paths[0]!.travelerIds.filter((i) => !subset.includes(i));
        split.paths.push({ ...emptied!, travelerIds: subset, visitIds: [] });
      } else {
        for (const v of visits) delete v.attendance;
        next.splits = next.splits.filter((s) => s !== split);
        continue;
      }
    }
    for (const v of visits) {
      if (!rebuilding && !emptied?.visitIds.includes(v.id)) {
        // Preserve the original host and explicit exceptions, even for a
        // visit attended entirely by guests from another path.
        if (v.attendance) {
          v.attendance.include = without(v.attendance.include);
          v.attendance.exclude = without(v.attendance.exclude);
          if (!v.attendance.include.length && !v.attendance.exclude.length && !v.attendance.crossing)
            delete v.attendance;
        }
        continue;
      }
      const people = remaining(v);
      if (!people.length) continue; // Legacy unstaffed path.
      const host =
        split.paths.find((p) => p.visitIds.includes(v.id) && p.travelerIds.some((i) => people.includes(i))) ??
        pathFor(split, people[0]!)!;
      assignVisit(next, v, split, host, people, !!v.attendance?.crossing, v.attendance?.include);
    }
  }
  return mergeRecords(base, next, base);
}
