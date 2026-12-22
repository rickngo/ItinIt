import { dateRange, datesOf, defaultGuests, stayWord } from "./accommodation";
import {
  addDays,
  agendaItems,
  activityVisit,
  attendees,
  formatTime,
  formatDate,
  passengers,
  fitsSplit,
  pathFor,
  samePeople,
  timeOverlaps,
  visitPath,
  type Path,
  type Split,
  type Traveler,
  clockFields,
  collections,
  daysBetween,
  flightLandings,
  instantAt,
  zoneAtInstant,
  zoneForClock,
  libraryItem,
  makeRange,
  localEndpoint,
  MAX_SUGGESTED_DURATION,
  newId,
  newRow,
  reusableActivities,
  shiftRange,
  validateTrip,
  type Collection,
  type Item,
  type Journey,
  type JourneyLeg,
  transportLeg,
  stayOptions,
  type HotelStay,
  type NightOverride,
  type SavedActivity,
  type Trip,
  type TimeRange,
  type TimedVisit,
} from "./model";

const tripDetailKeys = ["title", "destination", "startDate", "endDate", "timeZone"] as const;
const timedCollections = ["blocks", "visits", "splits"] as const;
type TripDetails = Pick<Trip, (typeof tripDetailKeys)[number]>;

export function updateTripDetails(trip: Trip, details: TripDetails): Trip {
  const next = structuredClone(trip);
  for (const key of tripDetailKeys) next[key] = details[key];
  if (trip.timeZone !== next.timeZone) applyTravelClocks(next);
  validateTrip(next);
  return next;
}

function applyTravelClocks(trip: Trip, changedFlights = false) {
  const landings = flightLandings(trip);
  for (const record of [...trip.visits, ...trip.blocks, ...trip.splits]) {
    const previous = record.time;
    const flight = landings.includes(previous.end) || ("flightTime" in record && !!record.flightTime);
    const localTransport = Boolean(previous.start.localZone);
    const fixed =
      flight ||
      localTransport ||
      ("bookings" in record &&
        record.bookings.length > 0 &&
        (changedFlights || landings.length > 0 || record.bookings.some((b) => b.ticketTime)));
    if (fixed) {
      const zone = localTransport
        ? previous.start.localZone!
        : zoneAtInstant(trip.timeZone, landings, previous.start.instant);
      if (!flight && "bookings" in record) {
        for (const booking of record.bookings) booking.ticketTime ??= structuredClone(previous);
      }
      record.time = {
        ...previous,
        start: { ...previous.start, zone },
        end: flight || localTransport ? previous.end : { ...previous.end, zone },
        displayDay: zone === previous.start.zone ? previous.displayDay : undefined,
      };
      continue;
    }
    const { date, time, endTime } = clockFields(previous);
    const zone = zoneForClock(trip, date, time, landings);
    if (zone === previous.start.zone) continue;
    const range = makeRange(date, time, endTime, zone);
    const local = clockFields(range);
    if (local.date !== date || local.time !== time || local.endTime !== endTime)
      throw Error(
        `A scheduled time on ${date} does not exist in ${zone}. Adjust that item before changing the itinerary clock.`,
      );
    record.time = range;
  }
}

function finishTravelEdit(before: Trip, next: Trip) {
  if (stable(flightLandings(before)) !== stable(flightLandings(next))) applyTravelClocks(next, true);
  return next;
}

const clean = (s?: string) => s?.trim() || "";
function named(t: Trip, collection: "regions" | "categories", name: string) {
  const existing = t[collection].find((r) => r.name.toLowerCase() === name.trim().toLowerCase());
  if (existing) return existing.id;
  const row = { ...newRow(t), name: name.trim() };
  t[collection].push(row);
  return row.id;
}
function removePlacement(t: Trip, id: string) {
  t.dayIdeas = t.dayIdeas.filter((r) => r.id !== id);
  t.visits = t.visits.filter((r) => r.id !== id);
  t.stays = t.stays.filter((r) => r.id !== id);
}
function setVisitPath(t: Trip, visitId: string, pathId?: string | null) {
  const paths = t.splits.flatMap((split) => split.paths);
  if (pathId && !paths.some((path) => path.id === pathId)) throw Error("This path is no longer available.");
  for (const path of paths) {
    if (path.id === pathId) {
      if (!path.visitIds.includes(visitId)) path.visitIds.push(visitId);
    } else if (path.visitIds.includes(visitId)) {
      path.visitIds = path.visitIds.filter((id) => id !== visitId);
    }
  }
}
// A visit has one host plan. Guests and exceptions reference that same row.
// No host means the whole trip attends, including travelers added later.
function assignVisit(
  t: Trip,
  visit: TimedVisit,
  split: Split,
  host: Path,
  ids: string[],
  crossing = false,
  pinned: string[] = [],
) {
  if (!ids.length) throw Error("Choose at least one traveler.");
  if (!fitsSplit(split.time, visit.time) && !crossing)
    throw Error("Adjust the split or explicitly assign this crossing visit.");
  const include = ids.filter((id) => !host.travelerIds.includes(id) || pinned.includes(id));
  const exclude = host.travelerIds.filter((id) => !ids.includes(id));
  setVisitPath(t, visit.id, host.id);
  if (include.length || exclude.length || crossing)
    visit.attendance = { include, exclude, crossing: crossing || undefined };
  else delete visit.attendance;
}

function shareVisit(t: Trip, visit: TimedVisit) {
  setVisitPath(t, visit.id, null);
  delete visit.attendance;
}

export function splitVisits(trip: Trip, split: Split) {
  return trip.visits.filter(
    (v) =>
      split.paths.some((p) => p.visitIds.includes(v.id)) ||
      (!visitPath(trip, v.id) && activityVisit(trip, v) && fitsSplit(split.time, v.time)),
  );
}

export function addTravelers(trip: Trip, people: Traveler[]) {
  const t = structuredClone(trip);
  for (const person of people) {
    if (
      !person.name.trim() ||
      t.travelers.some((row) => row.name.toLowerCase() === person.name.trim().toLowerCase())
    )
      throw Error("Give each traveler a distinct name.");
    t.travelers.push({ ...person, name: person.name.trim() });
    for (const split of t.splits) split.paths[0].travelerIds.push(person.id);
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
    const { date, time, zone } = localEndpoint(item.departure ?? visit.time.start);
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
        split.paths[0].travelerIds = split.paths[0].travelerIds.filter((i) => !subset.includes(i));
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
        pathFor(split, people[0])!;
      assignVisit(next, v, split, host, people, !!v.attendance?.crossing, v.attendance?.include);
    }
  }
  return mergeRecords(base, next, base);
}

export type VisitAction = "fresh" | "shared" | "copy" | "take";
export type SeparatePlan = {
  time: TimeRange;
  forId: string;
  joining: string[];
  guests: Traveler[];
  action: VisitAction;
  keepBookings: boolean;
  choices: Record<string, VisitAction>;
  fromVisit?: string;
};

export function affectedVisits(trip: Trip, time: TimeRange, forId: string) {
  return trip.visits
    .filter(
      (v) =>
        activityVisit(trip, v) &&
        timeOverlaps(time, v.time) &&
        (!visitPath(trip, v.id) || attendees(trip, v).includes(forId)),
    )
    .sort((a, b) => Date.parse(a.time.start.instant) - Date.parse(b.time.start.instant));
}

function copyVisit(t: Trip, visit: TimedVisit) {
  const copy = { ...structuredClone(visit), ...newRow(t), bookings: [] };
  delete copy.attendance;
  delete copy.flightTime;
  t.visits.push(copy);
  return copy;
}

export function planSeparately(trip: Trip, draft: SeparatePlan): Trip {
  const t = addTravelers(trip, draft.guests);
  const { time, joining, forId, fromVisit } = draft;
  let split = t.splits.find((s) => timeOverlaps(s.time, time));
  if (
    split &&
    (split.time.start.instant !== time.start.instant || split.time.end.instant !== time.end.instant)
  )
    throw Error("Use the existing period to split again, or choose times that don’t overlap.");
  if (!split) {
    split = {
      ...newRow(t),
      title: "Separate plans",
      time,
      paths: [{ id: newId(), name: "Original", travelerIds: t.travelers.map((p) => p.id), visitIds: [] }],
    };
    t.splits.push(split);
  }
  const source = pathFor(split, forId);
  if (!source || !joining.includes(forId) || joining.some((id) => !source.travelerIds.includes(id)))
    throw Error("Choose travelers from the same plan.");
  const remaining = source.travelerIds.filter((id) => !joining.includes(id));
  if (!remaining.length) throw Error("Leave at least one traveler in the current plan.");
  const affected = affectedVisits(t, time, forId);
  if (fromVisit && !affected.some((v) => v.id === fromVisit && fitsSplit(time, v.time)))
    throw Error("Keep the starting visit inside the separate plan.");
  const path: Path = { id: newId(), name: "", travelerIds: joining, visitIds: [] };
  let number = split.paths.length + 1;
  do {
    path.name = "Plan " + number++;
  } while (split.paths.some((p) => p.name.toLowerCase() === path.name.toLowerCase()));
  // Take the old attendance snapshot before the two plans change membership.
  const rows = affected.map((visit) => ({
    visit,
    before: attendees(t, visit),
    owner: visitPath(t, visit.id),
  }));
  source.travelerIds = remaining;
  split.paths.push(path);
  for (const { visit, before, owner } of rows) {
    const crossing = !fitsSplit(time, visit.time);
    const action =
      visit.id === fromVisit
        ? "take"
        : (draft.choices[visit.id] ??
          (crossing || (draft.keepBookings && visit.bookings.length) ? "shared" : draft.action));
    const pinned = visit.attendance?.include ?? [];
    if (action === "shared") {
      if (owner)
        assignVisit(t, visit, split, owner, [...new Set([...before, ...joining])], crossing, [
          ...pinned,
          ...joining,
        ]);
      continue;
    }
    if (action === "take") {
      const otherGroups = before.filter((id) => !remaining.includes(id) && !joining.includes(id));
      assignVisit(t, visit, split, path, [...joining, ...otherGroups], crossing, pinned);
      continue;
    }
    const others = before.filter(
      (id) => !joining.includes(id) || (action === "fresh" && pinned.includes(id)),
    );
    if (!others.length) {
      // Keep a sole attendee's original occurrence, including its booking.
      assignVisit(t, visit, split, path, joining, crossing, pinned);
      continue;
    }
    assignVisit(t, visit, split, owner ?? source, others, crossing, pinned);
    if (action === "copy") assignVisit(t, copyVisit(t, visit), split, path, joining, crossing);
  }
  validateTrip(t);
  return t;
}

export function changeMembers(trip: Trip, splitId: string, pathId: string, ids: string[], time: TimeRange) {
  const t = structuredClone(trip);
  const split = t.splits.find((s) => s.id === splitId)!;
  const path = split.paths.find((p) => p.id === pathId)!;
  if (path === split.paths[0] || !ids.length)
    throw Error("Remove the separate plan to return everyone to the original plan.");
  const leaving = path.travelerIds.filter((id) => !ids.includes(id));
  split.paths[0].travelerIds.push(...leaving);
  for (const other of split.paths) {
    if (other === path) continue;
    const previous = other.travelerIds;
    other.travelerIds = previous.filter((id) => !ids.includes(id));
    if (previous.length && !other.travelerIds.length)
      throw Error("Leave someone in each plan or remove the empty plan first.");
  }
  path.travelerIds = ids;
  split.time = time;
  for (const v of splitVisits(t, split)) {
    const host = visitPath(t, v.id);
    if (!host || !v.attendance) continue;
    v.attendance.exclude = v.attendance.exclude.filter((id) => host.travelerIds.includes(id));
    if (!attendees(t, v, host).length)
      throw Error("This change would leave a visit empty. Customize its attendance first.");
  }
  validateTrip(t);
  return t;
}

export function removePlan(trip: Trip, splitId: string, pathId: string, unschedule = false) {
  const t = structuredClone(trip);
  const split = t.splits.find((s) => s.id === splitId)!;
  const path = split.paths.find((p) => p.id === pathId)!;
  if (path === split.paths[0]) throw Error("Choose a separate plan to remove.");
  const last = split.paths.length === 2;
  for (const visit of splitVisits(t, split)) {
    const own = path.visitIds.includes(visit.id);
    if (
      last &&
      unschedule &&
      own &&
      !visit.bookings.length &&
      !visit.attendance?.include.length &&
      activityVisit(t, visit) &&
      visit.plan.kind === "activity"
    ) {
      removePlacement(t, visit.id);
    } else if (own || last) shareVisit(t, visit);
  }
  if (last) t.splits = t.splits.filter((s) => s !== split);
  else {
    split.paths[0].travelerIds.push(...path.travelerIds);
    split.paths = split.paths.filter((p) => p !== path);
  }
  validateTrip(t);
  return t;
}

export function changeAttendance(
  trip: Trip,
  splitId: string,
  visitId: string,
  ids: string[],
  independent = false,
) {
  const t = structuredClone(trip);
  const v = t.visits.find((v) => v.id === visitId);
  const split = t.splits.find((s) => s.id === splitId);
  if (!split || !v || !activityVisit(t, v) || !timeOverlaps(split.time, v.time) || !ids.length)
    throw Error("Choose attendees for a visit during this split.");
  const host = visitPath(t, visitId);
  const crossing = !fitsSplit(split.time, v.time);
  const bestPlan = (people: string[]) =>
    split.paths.find((p) => samePeople(p.travelerIds, people)) ??
    (host && host.travelerIds.some((id) => people.includes(id)) ? host : pathFor(split, people[0])!);
  if (independent) {
    const before = attendees(t, v, host);
    const remaining = before.filter((id) => !ids.includes(id));
    if (!remaining.length || ids.some((id) => !before.includes(id)))
      throw Error("Leave at least one attendee on the original visit.");
    assignVisit(t, v, split, bestPlan(remaining), remaining, crossing, v.attendance?.include);
    assignVisit(t, copyVisit(t, v), split, bestPlan(ids), ids, crossing);
  } else if (
    samePeople(
      ids,
      t.travelers.map((t) => t.id),
    )
  )
    shareVisit(t, v);
  else assignVisit(t, v, split, bestPlan(ids), ids, crossing, v.attendance?.include);
  validateTrip(t);
  return t;
}

function rememberConfirmation(visit: TimedVisit) {
  if (!visit.flightTime)
    for (const booking of visit.bookings) booking.ticketTime ??= structuredClone(visit.time);
}
function moveBlock(t: Trip, id: string, next: TimeRange) {
  const b = t.blocks.find((r) => r.id === id)!;
  const delta = Date.parse(next.start.instant) - Date.parse(b.time.start.instant);
  const landings = flightLandings(t);
  for (const v of t.visits) {
    if (v.regionBlockId !== id || !delta) continue;
    rememberConfirmation(v);
    const shifted = shiftRange(v.time, delta);
    const zone = zoneAtInstant(t.timeZone, landings, shifted.start.instant);
    if (zone !== shifted.start.zone) delete shifted.displayDay;
    shifted.start.zone = zone;
    if (!landings.includes(v.time.end)) shifted.end.zone = zone;
    v.time = shifted;
  }
  b.time = next;
}
function moveRange(range: TimeRange, day: string, time: string, zone: string): TimeRange {
  const target = makeRange(day, time, null, zone);
  const shifted = shiftRange(range, Date.parse(target.start.instant) - Date.parse(range.start.instant));
  shifted.start.zone = zone;
  if (!range.start.localZone && range.start.zone === range.end.zone) shifted.end.zone = zone;
  shifted.displayDay = target.displayDay;
  return shifted;
}

export function moveSplit(trip: Trip, id: string, day: string, time: string) {
  const next = structuredClone(trip);
  const split = next.splits.find((entry) => entry.id === id);
  if (!split) throw Error("This split is no longer available.");

  const visitIds = new Set(splitVisits(next, split).map((v) => v.id));
  const visits = next.visits.filter((visit) => visitIds.has(visit.id));
  const movedEnds = new Set(visits.map((visit) => visit.time.end));
  const landings = flightLandings(next).filter((end) => !movedEnds.has(end));
  const zone = zoneForClock(next, day, time, landings);
  const dayDelta = daysBetween(clockFields(split.time).date, day);
  const shifted = moveRange(split.time, day, time, zone);
  if (clockFields(shifted).time !== time) throw Error("Choose a start time that exists on this date.");

  const delta = Date.parse(shifted.start.instant) - Date.parse(split.time.start.instant);
  if (!delta && zone === split.time.start.zone && shifted.displayDay === split.time.displayDay) return next;

  split.time = shifted;
  for (const visit of visits) {
    for (const booking of visit.bookings) {
      if (!visit.flightTime) booking.ticketTime ??= structuredClone(visit.time);
    }
    const time = shiftRange(visit.time, delta);
    time.start.zone = zone;
    if (!visit.route) time.end.zone = zone;
    delete time.displayDay;
    if (visit.time.displayDay) time.displayDay = addDays(visit.time.displayDay, dayDelta);
    visit.time = time;
  }
  return finishTravelEdit(trip, next);
}

export function resizeSplit(trip: Trip, id: string, endTime: string): Trip {
  const split = trip.splits.find((entry) => entry.id === id);
  if (!split) throw Error("This split is no longer available.");

  const { date, endTime: previousEnd } = clockFields(split.time);
  if (endTime === previousEnd) return trip;
  const end = {
    ...split.time.end,
    instant: instantAt(date, endTime, split.time.start.zone),
  };
  const time = { ...split.time, end };
  if (clockFields(time).endTime !== endTime) throw Error("Choose an end time that exists on this date.");
  const next = {
    ...trip,
    splits: trip.splits.map((entry) => (entry.id === id ? { ...entry, time } : entry)),
  };
  validateTrip(next);
  return next;
}

// Keep an existing confirmation anchored to the original dates across all moves.
function preserveReservations(before: HotelStay, after: HotelStay) {
  for (const booking of after.bookings) {
    const old = before.bookings.find((b) => b.activityId === booking.activityId);
    booking.reserved = old?.reserved ?? datesOf(old ? before : after);
  }
}

export function saveStay(trip: Trip, stay: HotelStay, additions: SavedActivity[] = []) {
  const next = structuredClone(trip);
  const row = structuredClone(stay);
  const original = next.stays.find((s) => s.id === row.id);
  preserveReservations(original ?? row, row);
  if (original) next.stays[next.stays.indexOf(original)] = row;
  else next.stays.push(row);
  for (const property of additions) {
    if (!property.name.trim()) throw Error("Enter the property name or select a saved place.");
    next.activities.push({ ...property, name: property.name.trim() });
  }
  validateTrip(next);
  return next;
}

export function changeNight(
  trip: Trip,
  day: string,
  travelerId?: string,
  status?: NightOverride["status"],
  reason?: string,
) {
  const next = structuredClone(trip);
  const current = next.nightOverrides.find((n) => n.day === day && n.travelerId === travelerId);
  next.nightOverrides = next.nightOverrides.filter((n) => n !== current);
  if (status)
    next.nightOverrides.push({
      ...newRow(trip, current?.id),
      day,
      travelerId,
      status,
      reason: reason?.trim() || undefined,
    });
  validateTrip(next);
  return next;
}

export function applyItem(trip: Trip, draft: Item, travelerId?: string): Trip {
  const t = structuredClone(trip);
  if (draft.kind === "block") {
    if (!draft.date || !draft.time || !draft.endTime || !clean(draft.region))
      throw Error("Enter the region, date, start and end.");
    const time = makeRange(draft.date, draft.time, draft.endTime, zoneForClock(t, draft.date, draft.time));
    const regionId = named(t, "regions", draft.region!);
    const block = t.blocks.find((b) => b.id === draft.id);
    if (block) {
      moveBlock(t, block.id, time);
      block.title = draft.title.trim();
      block.regionId = regionId;
    } else
      t.blocks.push({
        ...newRow(t, draft.id),
        title: draft.title.trim(),
        regionId,
        time,
      });
    return finishTravelEdit(trip, t);
  }
  const original = agendaItems(trip).find((i) => i.id === draft.id);
  let a = t.activities.find((a) => a.id === (draft.activityId ?? draft.id));
  const reusable = a ? undefined : reusableActivities(t).find((entry) => entry.id === draft.activityId);
  const choice = !!draft.options?.length;
  // Editing a choice changes the slot label. Its candidate places have their own identities.
  const reuseMode =
    a?.kind === "transport" && draft.id !== a.id && draft.category === "transport" && draft.date && !choice;
  // Scheduling a saved idea must never write stale research back to its row.
  const savedVisit = a && draft.date && a.kind !== "transport";
  if ((!choice || !a) && !reuseMode && !savedVisit) {
    const fields = {
      name: draft.title.trim(),
      kind: draft.category,
      subcategory: draft.subcategory || undefined,
      policyIn: draft.policyIn || undefined,
      policyOut: draft.policyOut || undefined,
      subRegion: clean(draft.subRegion) || undefined,
      suggestedDuration: draft.suggestedDuration,
      address: clean(draft.location),
      website: clean(draft.url),
      notes: clean(draft.activityNotes),
      regionId: clean(draft.region) ? named(t, "regions", draft.region!) : null,
      categoryIds: [
        ...new Set(
          (draft.tags || [])
            .map((s) => s.trim())
            .filter(Boolean)
            .map((s) => named(t, "categories", s)),
        ),
      ],
    };
    if (a) Object.assign(a, fields);
    else {
      a = { ...newRow(t, reusable?.id), ...fields };
      if (!choice) t.activities.push(a);
    }
  }
  const source = a!;
  const entryId = original?.id ?? newId();
  if (original) removePlacement(t, original.id);
  if (original?.pathId || draft.pathId) {
    const selectedPath = draft.pathId === undefined ? original?.pathId : draft.pathId;
    setVisitPath(t, entryId, draft.date && draft.time && draft.category !== "hotel" ? selectedPath : null);
  }
  if (!draft.date) return finishTravelEdit(trip, t);
  const row = newRow(t, entryId);
  if (draft.category === "hotel") {
    const existing = trip.stays.find((s) => s.id === entryId);
    if (existing) throw Error("Open the stay to edit its dates and reservations.");
    return saveStay(t, {
      ...row,
      travelerIds: defaultGuests(t, travelerId, draft.date, source.policyIn),
      activityId: source.id,
      checkIn: draft.date,
      checkOut: draft.endDate || addDays(draft.date, 1),
      notes: draft.notes,
      bookings: draft.booked ? [{ activityId: source.id, reference: draft.bookingReference }] : [],
    });
  }
  if (!draft.time) {
    if (original?.booked) throw Error("Keep a time for this booking or remove the booking first.");
    t.dayIdeas.push({
      ...row,
      activityId: source.id,
      order: t.dayIdeas.length,
      notes: draft.notes || undefined,
      placement: draft.blockId
        ? { kind: "region", blockId: draft.blockId }
        : { kind: "day", date: draft.date },
    });
    return finishTravelEdit(trip, t);
  }
  for (const o of [...(draft.options ?? []), ...(draft.libraryOnlyOptions ?? [])]) {
    if (!o.title.trim()) throw Error("Name each option.");
    const existing = t.activities.find((a) => a.id === o.id);
    if (!existing)
      t.activities.push({
        ...newRow(t, o.id),
        name: o.title.trim(),
        kind: draft.category,
        categoryIds: [],
        regionId: source.regionId,
      });
  }
  const ids = (draft.options ?? []).map((o) => o.id);
  const plan: TimedVisit["plan"] = ids.length
    ? {
        kind: "choice",
        label: draft.title.trim(),
        candidateActivityIds: ids,
        primaryActivityId: draft.primaryOptionId ?? null,
      }
    : { kind: "activity", activityId: source.id };
  const bookedActivityId =
    draft.bookedActivityId || draft.primaryOptionId || (ids.length ? ids[0] : source.id);
  const flight =
    draft.category === "transport" && source.subcategory === "Flight" && !!draft.route && !choice;
  const localTransport = draft.category === "transport" && !!draft.route && !choice;
  const existingVisit = trip.visits.find((visit) => visit.id === draft.id);
  const bookings: TimedVisit["bookings"] = (choice ? Boolean(draft.bookedActivityId) : draft.booked)
    ? [
        {
          activityId: bookedActivityId,
          reference: draft.bookingReference,
          ticketTime: flight
            ? undefined
            : localTransport
              ? (existingVisit?.bookings.find((b) => b.activityId === bookedActivityId)?.ticketTime ??
                draft.ticketTime)
              : draft.ticketTime,
        },
      ]
    : [];
  if (choice) {
    // The booking editor edits the first reservation. Keep other retained candidates’ reservations.
    for (const booking of draft.optionBookings ?? original?.optionBookings?.slice(1) ?? []) {
      if (ids.includes(booking.activityId) && booking.activityId !== draft.bookedActivityId)
        bookings.push({ ...booking });
    }
  }
  const sameClocks = original?.time === draft.time && original.endTime === draft.endTime;
  const landings = flightLandings(t);
  const zone = zoneForClock(t, draft.date, draft.time);
  const ticket = draft.useTicketTime ? draft.ticketTime : undefined;
  const ticketZone = ticket && zoneAtInstant(t.timeZone, landings, ticket.start.instant);
  const time =
    ticket && ticketZone
      ? {
          start: {
            ...ticket.start,
            zone: ticketZone,
            ...(localTransport ? { localZone: ticket.start.zone } : {}),
          },
          end: { ...ticket.end, zone: localTransport ? ticket.end.zone : ticketZone },
        }
      : existingVisit && sameClocks
        ? original.date === draft.date
          ? structuredClone(existingVisit.time)
          : moveRange(existingVisit.time, draft.date, draft.time, zone)
        : makeRange(
            draft.date,
            draft.time,
            draft.endTime,
            zone,
            choice ? undefined : source.suggestedDuration,
          );
  if (flight && draft.ticketTime) time.end.zone = draft.ticketTime.end.zone;
  if (!flight) {
    for (const booking of bookings) {
      const previous = existingVisit?.bookings.find((b) => b.activityId === booking.activityId);
      booking.ticketTime ??= structuredClone(previous?.ticketTime ?? (previous ? existingVisit!.time : time));
    }
  }
  const unchangedFlightTimes =
    time.start.instant === existingVisit?.time.start.instant &&
    time.end.instant === existingVisit.time.end.instant &&
    time.start.localZone === original?.departure?.zone &&
    time.end.zone === existingVisit.time.end.zone;
  t.visits.push({
    ...row,
    attendance:
      original?.pathId && draft.pathId !== null && (!draft.pathId || draft.pathId === original.pathId)
        ? existingVisit?.attendance
        : undefined,
    flightTime: flight
      ? ((unchangedFlightTimes ? existingVisit?.flightTime : undefined) ?? draft.ticketTime)
      : undefined,
    plan,
    ...(draft.category === "transport" && !choice && draft.route ? { route: draft.route } : {}),
    regionBlockId: draft.blockId || null,
    time,
    notes: draft.notes,
    bookings,
  });
  if (!existingVisit && !draft.pathId && travelerId && draft.pathId !== null) {
    const split = t.splits.find((s) => fitsSplit(s.time, time));
    if (split && activityVisit(t, t.visits.at(-1)!)) setVisitPath(t, entryId, pathFor(split, travelerId)?.id);
  }
  return finishTravelEdit(trip, t);
}
export function moveEntry(
  trip: Trip,
  id: string,
  date: string,
  time?: string,
  blockId?: string,
  pathId?: string,
  travelerId?: string,
): Trip {
  const t = structuredClone(trip);
  const b = t.blocks.find((b) => b.id === id),
    v = t.visits.find((v) => v.id === id),
    s = t.stays.find((s) => s.id === id);
  if (pathId && (!time || blockId || b || s || t.activities.some((a) => a.id === id && a.kind === "hotel")))
    throw Error("Only timed visits can be placed on a group path.");
  if ((v || b) && time) {
    const landings = flightLandings(t, v?.id);
    const shifted = moveRange(
      (v || b)!.time,
      date,
      time,
      v?.time.start.localZone ?? zoneForClock(t, date, time, landings),
    );
    if (v?.route && blockId) throw Error("Move transport to the main agenda.");
    if (v?.flightTime) shifted.end.zone = v.time.end.zone;
    if (b) moveBlock(t, id, shifted);
    else if (v) {
      rememberConfirmation(v);
      v.time = shifted;
      v.regionBlockId = blockId ?? null;
      if (pathId || blockId) {
        if (blockId && visitPath(t, id))
          throw Error("Share this visit with everyone before adding it to an outing.");
        setVisitPath(t, id, pathId ?? null);
        delete v.attendance;
      }
    }
    return finishTravelEdit(trip, t);
  }
  if (b) throw Error("Drop a region onto a time on the agenda.");
  if (s) {
    const nights = daysBetween(s.checkIn, s.checkOut);
    preserveReservations(s, s);
    s.checkIn = date;
    s.checkOut = addDays(date, nights);
    return finishTravelEdit(trip, t);
  }
  const a = reusableActivities(t).find((a) => a.id === id) ?? t.activities.find((a) => a.id === id);
  const item = a ? libraryItem(t, a) : agendaItems(t).find((i) => i.id === id);
  if (!item) throw Error("This activity is no longer available.");
  if (v && !time && (v.bookings.length || v.plan.kind === "choice" || v.notes || v.route))
    throw Error(
      "Use the visit editor to change the placement of a booked visit or a visit with notes or options.",
    );
  let endTime: string | null = null;
  if (pathId && time && item.suggestedDuration === undefined) {
    const split = trip.splits.find((s) => s.paths.some((p) => p.id === pathId));
    const defaultRange = makeRange(date, time, null, zoneForClock(trip, date, time));
    if (split && Date.parse(defaultRange.end.instant) > Date.parse(split.time.end.instant))
      endTime = clockFields(split.time).endTime;
  }
  return applyItem(
    trip,
    {
      ...item,
      date,
      time: time || null,
      endTime,
      notes: item.kind === "activity" ? "" : item.notes,
      blockId: blockId || null,
      pathId: pathId ?? item.pathId,
    },
    travelerId,
  );
}
export function saveMode(trip: Trip, mode: SavedActivity) {
  const t = structuredClone(trip);
  const name = mode.name.trim();
  if (!name) throw Error("Enter a name for this mode.");
  if (
    mode.kind !== "transport" ||
    t.activities.some(
      (a) => a.id !== mode.id && a.kind === "transport" && a.name.toLowerCase() === name.toLowerCase(),
    )
  )
    throw Error("Choose a different mode name.");
  const old = t.activities.find((a) => a.id === mode.id);
  if (old) {
    if (old.kind !== "transport" || old.subcategory !== mode.subcategory)
      throw Error("Create a new mode to change its type.");
    Object.assign(old, { name, notes: mode.notes, website: mode.website });
  } else t.activities.push({ ...mode, name });
  validateTrip(t);
  return t;
}

export type LegPlan = {
  travelerIds?: string[];
  id: string;
  mode: SavedActivity;
  route: NonNullable<Item["route"]>;
  date: string;
  arrivalDate: string;
  departureZone: string;
  arrivalZone: string;
  time?: TimeRange;
  booked: boolean;
  reference?: string;
  notes?: string;
  service?: string;
  seat?: string;
  duration?: number;
};

// A journey and all its agenda placements are edited in one transaction.
// Unscheduled legs never need an invented instant, including during migration.
export function saveJourney(trip: Trip, original: Journey | undefined, plans: LegPlan[]) {
  const t = structuredClone(trip);
  const old = new Map(original?.legs.map((l) => [l.id, transportLeg(trip, l)]));
  t.journeys = t.journeys.filter((j) => j.id !== original?.id);
  t.visits = t.visits.filter((v) => !old.has(v.id));
  for (const id of old.keys()) setVisitPath(t, id, null);
  const legs = plans.map((plan): JourneyLeg => {
    const previous = old.get(plan.id);
    const existing = trip.visits.find((v) => v.id === plan.id);
    const mode = t.activities.find((a) => a.id === plan.mode.id) ?? plan.mode;
    if (mode.kind !== "transport") throw Error("Choose a transport mode.");
    if (!t.activities.some((a) => a.id === mode.id)) t.activities.push(mode);
    const activityId = mode.id;
    const route = { from: plan.route.from.trim(), to: plan.route.to.trim() };
    const notes = clean(plan.notes) || undefined;
    const ticketTime = previous?.booking ? (previous.ticket ?? plan.time) : plan.time;
    const booking = plan.booked
      ? { activityId, reference: clean(plan.reference) || undefined, ticketTime }
      : undefined;
    const leg: JourneyLeg = {
      id: plan.id,
      travelerIds: plan.travelerIds,
      service: clean(plan.service) || undefined,
      seat: clean(plan.seat) || undefined,
      duration: plan.duration,
      reservedRoute: booking
        ? (previous?.reservedRoute ?? (previous?.booking && previous.route) ?? route)
        : undefined,
    };
    if (!plan.time) {
      leg.pending = {
        activityId,
        route,
        date: plan.date,
        arrivalDate: plan.arrivalDate,
        departureZone: plan.departureZone,
        arrivalZone: plan.arrivalZone,
        notes,
        booking,
      };
      return leg;
    }
    const { start, end } = plan.time;
    const flight = mode.subcategory === "Flight";
    const unchangedTime =
      previous?.departure?.zone === start.zone &&
      previous.arrival?.zone === end.zone &&
      Date.parse(previous.departure.instant) === Date.parse(start.instant) &&
      Date.parse(previous.arrival.instant) === Date.parse(end.instant);
    // A neighboring leg or passenger edit must not rewrite the actual
    // placement, confirmation or revision of a leg left as entered.
    if (
      existing &&
      unchangedTime &&
      previous.mode.id === activityId &&
      previous.route?.from === route.from &&
      previous.route.to === route.to &&
      clean(previous.notes) === clean(notes) &&
      !!previous.booking === !!booking &&
      clean(previous.booking?.reference) === clean(booking?.reference)
    ) {
      t.visits.push(structuredClone(existing));
      return leg;
    }
    t.visits.push({
      ...newRow(t, plan.id),
      revision: existing?.revision ?? 1,
      plan: { kind: "activity", activityId },
      route,
      notes,
      bookings: booking ? [booking] : [],
      time: { start: { ...start, localZone: start.zone }, end },
      flightTime: flight ? (unchangedTime && existing?.flightTime) || ticketTime : undefined,
      regionBlockId: null,
    });
    return leg;
  });
  if (legs.length) {
    const row = trip.journeys.find((j) => j.id === original?.id) ?? newRow(t);
    t.journeys.push({ ...row, legs });
  }
  finishTravelEdit(trip, t);
  validateTrip(t);
  return t;
}

export function deleteEntry(trip: Trip, id: string) {
  const t = structuredClone(trip);
  const b = t.blocks.find((b) => b.id === id);
  if (b) {
    for (const i of t.dayIdeas)
      if (i.placement.kind === "region" && i.placement.blockId === id)
        i.placement = { kind: "day", date: clockFields(b.time).date };
    for (const v of t.visits) if (v.regionBlockId === id) v.regionBlockId = null;
    t.blocks = t.blocks.filter((b) => b.id !== id);
  } else if (t.activities.some((a) => a.id === id)) {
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
  }
  return finishTravelEdit(trip, t);
}

// A missing property means leave that field alone. Empty text or null clears it.
export type ActivityChanges = {
  category?: "activity" | "food";
  customCategory?: string;
  subcategory?: string;
  region?: string;
  subRegion?: string;
  duration?: number | null;
};

export function editActivities(trip: Trip, ids: string[], changes: ActivityChanges) {
  const next = structuredClone(trip);
  const selected = new Set(ids);
  if (!selected.size) throw Error("Choose activities to edit.");
  for (const a of next.activities) {
    if (!selected.delete(a.id)) continue;
    if (a.kind === "hotel" || a.kind === "transport" || a.id.startsWith("reusable-activity-"))
      throw Error("Choose saved activities or meals.");
    if (changes.category && changes.category !== a.kind) {
      a.kind = changes.category;
      delete a.subcategory;
    }
    if (changes.customCategory) {
      const id = changes.customCategory;
      if (!next.categories.some((c) => c.id === id)) throw Error("Choose a saved category.");
      if (!a.categoryIds.includes(id)) a.categoryIds.push(id);
    }
    if (changes.subcategory !== undefined) a.subcategory = clean(changes.subcategory) || undefined;
    if (changes.region !== undefined)
      a.regionId = clean(changes.region) ? named(next, "regions", changes.region) : null;
    if (changes.subRegion !== undefined) a.subRegion = clean(changes.subRegion) || undefined;
    if (changes.duration !== undefined) {
      const value = changes.duration;
      if (value !== null && (!Number.isInteger(value) || value < 1 || value > MAX_SUGGESTED_DURATION))
        throw Error("Use 1 to 1,439 whole minutes.");
      a.suggestedDuration = value ?? undefined;
    }
  }
  if (selected.size) throw new EditConflict();
  validateTrip(next);
  return next;
}

export type GroupAction =
  | { kind: "move" | "duplicate"; date: string }
  | { kind: "shift"; minutes: number }
  | { kind: "remove"; unschedule?: boolean };

// Resolve parents before computing offsets or allocating any copies. A shared
// occurrence, a multi-day leg and a stay each have just one identity.
export function selectionScope(trip: Trip, selection: string[]) {
  const ids = new Set(selection);
  for (const split of trip.splits)
    if (ids.has(split.id)) for (const visit of splitVisits(trip, split)) ids.add(visit.id);
  for (const v of trip.visits) if (v.regionBlockId && ids.has(v.regionBlockId)) ids.add(v.id);
  for (const idea of trip.dayIdeas)
    if (idea.placement.kind === "region" && ids.has(idea.placement.blockId)) ids.add(idea.id);
  return scopeForIds(trip, ids);
}

// Never expand copies a second time. Until moved, a copied split occupies
// the original interval and would pick up the original shared visits too.
function scopeForIds(trip: Trip, ids: Set<string>) {
  const selected = (row: { id: string }) => ids.has(row.id);
  const splits = trip.splits.filter(selected);
  const blocks = trip.blocks.filter(selected);
  const visits = trip.visits.filter(selected);
  const ideas = trip.dayIdeas.filter(selected);
  const stays = trip.stays.filter(selected);
  const timed = [...splits, ...blocks, ...visits].sort(
    (a, b) => Date.parse(a.time.start.instant) - Date.parse(b.time.start.instant),
  );
  if (!ids.size || timed.length + ideas.length + stays.length !== ids.size) throw new EditConflict();
  const dates = [
    ...timed.map((r) =>
      r.time.start.localZone
        ? localEndpoint({ ...r.time.start, zone: r.time.start.localZone }).date
        : clockFields(r.time).date,
    ),
    ...stays.map((s) => s.checkIn),
    ...ideas.map(({ placement }) =>
      placement.kind === "day"
        ? placement.date
        : clockFields(trip.blocks.find((b) => b.id === placement.blockId)!.time).date,
    ),
  ];
  return { ids, splits, blocks, visits, ideas, stays, timed, firstDay: dates.sort()[0] };
}

function removeSelection(t: Trip, scope: ReturnType<typeof selectionScope>, unschedule = false) {
  const { ids, splits } = scope;
  // Ending separate plans keeps visits shared by default, just as in the split editor.
  for (const split of splits) {
    for (const v of splitVisits(t, split)) {
      const host = visitPath(t, v.id);
      if (
        !unschedule ||
        !host ||
        host.id === split.paths[0].id ||
        v.bookings.length ||
        v.attendance?.include.length ||
        v.plan.kind !== "activity" ||
        !activityVisit(t, v)
      ) {
        ids.delete(v.id);
        shareVisit(t, v);
      }
    }
  }
  t.splits = t.splits.filter((s) => !ids.has(s.id));
  for (const split of t.splits)
    for (const path of split.paths) path.visitIds = path.visitIds.filter((id) => !ids.has(id));
  for (const journey of t.journeys) journey.legs = journey.legs.filter((l) => !ids.has(l.id));
  t.journeys = t.journeys.filter((j) => j.legs.length);
  t.blocks = t.blocks.filter((b) => !ids.has(b.id));
  t.visits = t.visits.filter((v) => !ids.has(v.id));
  t.dayIdeas = t.dayIdeas.filter((i) => !ids.has(i.id));
  t.stays = t.stays.filter((s) => !ids.has(s.id));
}

function duplicateSelection(t: Trip, scope: ReturnType<typeof selectionScope>) {
  const copies = new Map([...scope.ids].map((id) => [id, newId()]));
  const copy = <T extends { id: string }>(record: T) => ({
    ...structuredClone(record),
    ...newRow(t, copies.get(record.id)),
  });
  for (const b of scope.blocks) t.blocks.push(copy(b));
  for (const s of scope.stays) {
    const row = copy(s);
    row.bookings = [];
    row.options = s.options?.map(({ activityId }) => ({ activityId }));
    t.stays.push(row);
  }
  for (const idea of scope.ideas) {
    const row = copy(idea);
    const p = row.placement;
    if (p.kind === "region") p.blockId = copies.get(p.blockId) ?? p.blockId;
    row.order = t.dayIdeas.length;
    t.dayIdeas.push(row);
  }
  for (const v of scope.visits) {
    const row = copy(v);
    row.bookings = [];
    delete row.flightTime;
    if (row.regionBlockId) row.regionBlockId = copies.get(row.regionBlockId) ?? row.regionBlockId;
    t.visits.push(row);
    const host = visitPath(t, v.id);
    if (host && !scope.splits.some((s) => s.paths.includes(host))) host.visitIds.push(row.id);
  }
  for (const s of scope.splits) {
    const row = copy(s);
    for (const p of row.paths) {
      p.id = newId();
      p.visitIds = p.visitIds.map((id) => copies.get(id)!);
    }
    t.splits.push(row);
  }
  for (const j of [...t.journeys]) {
    const legs = j.legs
      .filter((l) => copies.has(l.id))
      .map((l) => ({
        id: copies.get(l.id)!,
        travelerIds: l.travelerIds,
        duration: l.duration,
        service: l.service,
      }));
    if (legs.length) t.journeys.push({ ...newRow(t), legs });
  }
  return copies;
}

export function changeSelection(trip: Trip, selection: string[], action: GroupAction) {
  const next = structuredClone(trip);
  const scope = selectionScope(next, selection);
  if (action.kind === "remove") {
    removeSelection(next, scope, action.unschedule);
  } else {
    const dateOnly =
      scope.stays.length ||
      scope.ideas.some((i) => i.placement.kind === "day" || !scope.ids.has(i.placement.blockId));
    if (action.kind === "shift" && dateOnly)
      throw Error("Choose Move to day for stays and untimed ideas, or select only timed plans.");
    if (action.kind === "shift" && (!Number.isSafeInteger(action.minutes) || !action.minutes))
      throw Error("Choose how many whole minutes to shift.");
    if (
      action.kind !== "shift" &&
      (!action.date || action.date < trip.startDate || action.date > trip.endDate)
    )
      throw Error("Choose a day within the trip.");
    const days = action.kind === "shift" ? 0 : daysBetween(scope.firstDay, action.date);
    if (action.kind === "move" && !days) throw Error("Choose a different day.");
    const copies = action.kind === "duplicate" ? duplicateSelection(next, scope) : undefined;
    const moving = copies ? scopeForIds(next, new Set(copies.values())) : scope;
    const landings = flightLandings(next).filter((end) => !moving.visits.some((v) => v.time.end === end));
    // Anchor to the first local start, then use a single elapsed offset across
    // all paths, clocks and nights. Never snap each child independently.
    let offset = action.kind === "shift" ? action.minutes * 60000 : 0;
    if (days && moving.timed.length) {
      const { start } = moving.timed[0].time;
      const local = localEndpoint({ ...start, zone: start.localZone ?? start.zone });
      const day = addDays(local.date, days);
      const zone = start.localZone ?? zoneForClock(next, day, local.time, landings);
      const instant = instantAt(day, local.time, zone);
      if (localEndpoint({ instant, zone }).time !== local.time)
        throw Error("The first start time doesn’t exist on this date. Choose another day.");
      offset = Date.parse(instant) - Date.parse(start.instant);
    }
    for (const s of moving.stays) {
      preserveReservations(s, s);
      s.checkIn = addDays(s.checkIn, days);
      s.checkOut = addDays(s.checkOut, days);
    }
    for (const i of moving.ideas) {
      if (i.placement.kind === "day") i.placement.date = addDays(i.placement.date, days);
      else if (days && !moving.ids.has(i.placement.blockId))
        throw Error("Select the outing to move its possible stops to another day.");
    }
    for (const v of moving.visits) rememberConfirmation(v);
    for (const row of moving.timed) {
      const original = row.time;
      row.time = shiftRange(original, offset);
      if (original.displayDay && action.kind === "shift") {
        const date = localEndpoint(row.time.start).date;
        // A shift back across midnight returns the visit to the same evening.
        if (date <= original.displayDay) delete row.time.displayDay;
      }
      if ("route" in row && row.route) {
        if (
          copies &&
          trip.activities.some(
            (a) => row.plan.kind === "activity" && row.plan.activityId === a.id && a.subcategory === "Flight",
          )
        )
          row.flightTime = structuredClone(row.time);
        continue;
      }
      const zone = zoneAtInstant(next.timeZone, landings, row.time.start.instant);
      if (zone !== row.time.start.zone) delete row.time.displayDay;
      row.time.start.zone = row.time.end.zone = zone;
    }
    for (const v of moving.visits) {
      if (!v.regionBlockId) continue;
      const parent = next.blocks.find((b) => b.id === v.regionBlockId)!;
      if (!moving.ids.has(parent.id) && !fitsSplit(parent.time, v.time))
        throw Error("Keep this visit inside its outing or select the whole outing.");
    }
  }
  finishTravelEdit(trip, next);
  validateTrip(next);
  return next;
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
  if (value && typeof value === "object")
    return (
      "{" +
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([k, v]) => JSON.stringify(k) + ":" + stable(v))
        .join(",") +
      "}"
    );
  return JSON.stringify(value);
}
export class EditConflict extends Error {
  constructor() {
    super("Someone else changed this too. Reopen it to see their version.");
  }
}
/** Everything one writer changed since `base`, laid over a newer trip where both changed the same records. */
export function keepMine(base: Trip, next: Trip, latest: Trip): Trip {
  const result = { ...structuredClone(latest) };
  for (const key of tripDetailKeys) if (base[key] !== next[key]) result[key] = next[key];
  for (const key of collections) {
    const rows = result[key] as RecordRow[];
    for (const id of changedRecords<RecordRow>(base[key], next[key])) {
      const mine = (next[key] as RecordRow[]).find((row) => row.id === id);
      const index = rows.findIndex((row) => row.id === id);
      if (index < 0) {
        if (mine) rows.push(structuredClone(mine));
      } else if (mine) rows[index] = { ...structuredClone(mine), revision: rows[index].revision };
      else rows.splice(index, 1);
    }
  }
  validateTrip(result);
  return result;
}

/** The plan as the server will save it when nobody else has changed it, so that it can be shown before the reply. */
export function foreseeEdit(base: Trip, next: Trip, latest: Trip, reviewed?: string[]): Trip {
  const result = mergeEdit(base, next, latest, reviewed);
  // The database returns records by ID. Use its order now, so that nothing moves when the reply arrives.
  for (const key of collections)
    if (result[key].length !== latest[key].length) result[key].sort((a, b) => a.id.localeCompare(b.id));
  return result;
}

export const sameTrip = (a: Trip, b: Trip) => stable(a) === stable(b);

export function mergeEdit(base: Trip, next: Trip, latest: Trip, reviewed: string[] = []): Trip {
  // Ordinary saves may append guests. Deletion requires its own fresh review.
  if (
    base.travelers.some((t) => !next.travelers.some((n) => n.id === t.id && sameRecord(t, n))) ||
    (stable(base.travelers) !== stable(next.travelers) && stable(base.travelers) !== stable(latest.travelers))
  )
    throw new EditConflict();
  return mergeRecords(base, next, latest, reviewed);
}

function mergeRecords(base: Trip, next: Trip, latest: Trip, reviewed: string[] = []): Trip {
  // Copies and carried records can depend on rows that the edit itself
  // doesn't write. Check them at the same boundary as the other revisions.
  if (reviewed.length) {
    const ids = new Set(reviewed);
    const snapshot = (trip: Trip) => {
      const dependencies = new Set(ids);
      for (const j of trip.journeys)
        if (j.legs.some((l) => ids.has(l.id))) {
          dependencies.add(j.id);
          j.legs.forEach((l) => dependencies.add(l.id));
        }
      for (const split of trip.splits)
        if (ids.has(split.id)) splitVisits(trip, split).forEach((v) => dependencies.add(v.id));
      for (const v of trip.visits) if (v.regionBlockId && ids.has(v.regionBlockId)) dependencies.add(v.id);
      for (const i of trip.dayIdeas)
        if (i.placement.kind === "region" && ids.has(i.placement.blockId)) dependencies.add(i.id);
      return collections.map((k) =>
        trip[k].filter((r) => dependencies.has(r.id)).sort((a, b) => a.id.localeCompare(b.id)),
      );
    };
    if (stable(snapshot(base)) !== stable(snapshot(latest))) throw new EditConflict();
  }
  if (base.id !== next.id || latest.id !== next.id) throw new EditConflict();
  const result = structuredClone(latest);
  if (base.timeZone !== latest.timeZone) throw new EditConflict();
  // A participant or period change can silently alter the scope of a visit
  // edit, even when the two edits touch different rows. Recheck that context.
  if ([base, next, latest].some((t) => t.journeys.length || t.splits.length || t.stays.length)) {
    const touched = <T extends { id: string }>(before: T[], after: T[]) => {
      const rows = new Map(after.map((r) => [r.id, r]));
      const changes: T[] = [];
      for (const row of before) {
        const edited = rows.get(row.id);
        if (!edited || stable(row) !== stable(edited)) {
          changes.push(row);
          if (edited) changes.push(edited);
        }
        rows.delete(row.id);
      }
      return changes.concat([...rows.values()]);
    };
    const conflicts = (groups: Trip, edits: Trip) => {
      const roster = touched(base.travelers, groups.travelers).length > 0;
      const periods = touched(base.splits, groups.splits);
      if (!roster && !periods.length) return false;
      if (
        roster &&
        (touched(base.splits, edits.splits).length ||
          touched(base.journeys, edits.journeys).length ||
          touched(base.stays, edits.stays).some((s) => !s.travelerIds && s.bookings.length))
      )
        return true;
      return touched(base.visits, edits.visits).some(
        (visit) => (roster && visit.bookings.length) || periods.some((s) => timeOverlaps(visit.time, s.time)),
      );
    };
    if (conflicts(next, latest) || conflicts(latest, next)) throw new EditConflict();
  }
  // A change to either end of a connection invalidates a stale layover or
  // passenger review, even when the two writers edited different visit rows.
  for (const journey of base.journeys) {
    const snapshot = (t: Trip) =>
      stable([
        t.journeys.find((j) => j.id === journey.id),
        journey.legs.map((l) => t.visits.find((v) => v.id === l.id)),
      ]);
    const original = snapshot(base);
    if (original !== snapshot(next) && original !== snapshot(latest)) throw new EditConflict();
  }
  const originalLandings = stable(flightLandings(base));
  const changesClock = originalLandings !== stable(flightLandings(next));
  const concurrentClock = originalLandings !== stable(flightLandings(latest));
  if (
    (changesClock && timedCollections.some((key) => stable(base[key]) !== stable(latest[key]))) ||
    (concurrentClock && timedCollections.some((key) => stable(base[key]) !== stable(next[key])))
  )
    throw new EditConflict();
  if (
    base.timeZone !== next.timeZone &&
    timedCollections.some((key) =>
      latest[key].some((record) => !base[key].some((previous) => previous.id === record.id)),
    )
  )
    throw new EditConflict();
  for (const key of tripDetailKeys) {
    if (base[key] === next[key]) continue;
    if (base[key] !== latest[key]) throw new EditConflict();
    result[key] = next[key];
  }
  for (const block of base.blocks) {
    const changed = next.blocks.find((b) => b.id === block.id);
    if (changed && changed.time.start.instant === block.time.start.instant) continue;
    const children = (t: Trip) =>
      t.visits
        .filter((v) => v.regionBlockId === block.id)
        .map((v) => [v.id, v.revision])
        .sort();
    if (stable(children(base)) !== stable(children(latest))) throw new EditConflict();
  }
  for (const key of collections) {
    const rows = result[key] as Trip[Collection][number][];
    for (const previous of base[key]) {
      const edited = next[key].find((r) => r.id === previous.id);
      if (edited && stable({ ...previous, revision: 0 }) === stable({ ...edited, revision: 0 })) continue;
      const index = rows.findIndex((r) => r.id === previous.id);
      if (index < 0 || rows[index].revision !== previous.revision || !sameRecord(rows[index], previous))
        throw new EditConflict();
      if (edited) rows[index] = { ...edited, revision: previous.revision + 1 };
      else rows.splice(index, 1);
    }
    for (const added of next[key])
      if (!base[key].some((r) => r.id === added.id)) {
        if (rows.some((r) => r.id === added.id)) throw new EditConflict();
        const prior = collections
          .flatMap((k) => base[k] as Trip[Collection][number][])
          .find((r) => r.id === added.id);
        rows.push({ ...added, revision: prior ? prior.revision + 1 : 1 });
      }
  }
  validateTrip(result);
  // If another traveler filled the destination during review, the combined
  // plan needs a new overlap decision. Disjoint changes can still merge.
  if (
    timedCollections.some((k) => stable(base[k]) !== stable(latest[k])) &&
    timedCollections.some((k) => stable(base[k]) !== stable(next[k]))
  ) {
    const proposed = new Map(agendaItems(next).map((item) => [item.id, item.conflictIds]));
    const moved = new Set([
      ...changedRecords(base.visits, next.visits),
      ...changedRecords(base.blocks, next.blocks),
    ]);
    for (const item of agendaItems(result))
      if (moved.has(item.id) && item.conflictIds?.some((id) => !proposed.get(item.id)?.includes(id)))
        throw new EditConflict();
  }
  return result;
}

// Keep only the writer's intent in history. A successful server response can
// also contain unrelated edits that were never made in this session.
export type PersonalEdit = { before: Trip; after: Trip; label: string };

type RecordRow = Trip[Collection][number];
function sameRecord(a: RecordRow, b: RecordRow) {
  return stable({ ...a, revision: 0 }) === stable({ ...b, revision: 0 });
}

export function changedRecords<T extends RecordRow>(before: T[], after: T[]) {
  const prior = new Map(before.map((r) => [r.id, r]));
  const ids = new Set<string>();
  for (const r of after) {
    const old = prior.get(r.id);
    if (!old || !sameRecord(old, r)) ids.add(r.id);
    prior.delete(r.id);
  }
  return new Set([...ids, ...prior.keys()]);
}

export function personalEdit(before: Trip, after: Trip, label?: string): PersonalEdit | undefined {
  // Reversing a split created with guests must never delete those profiles.
  if (before.travelers.some((t) => !after.travelers.some((n) => n.id === t.id))) return;
  const guests = after.travelers.filter((n) => !before.travelers.some((t) => t.id === n.id));
  if (guests.length) before = addTravelers(before, guests);
  const keys = collections.filter((k) => changedRecords<RecordRow>(before[k], after[k]).size);
  if (!keys.length && tripDetailKeys.every((k) => before[k] === after[k])) return;
  if (!label) {
    if (keys.includes("splits")) label = "Separate plans";
    else if (keys.includes("journeys")) label = "Transport";
    else if (keys.includes("nightOverrides")) label = "Stay";
    else if (keys.length) {
      const priority: Collection[] = ["blocks", "visits", "dayIdeas", "stays", "activities", "travelers"];
      const k = priority.find((k) => keys.includes(k));
      if (k) {
        const [id] = changedRecords<RecordRow>(before[k], after[k]);
        for (const trip of [after, before]) {
          label =
            trip.activities.find((a) => a.id === id)?.name ??
            trip.travelers.find((t) => t.id === id)?.name ??
            agendaItems(trip).find((i) => i.id === id)?.title;
          if (label) break;
        }
      }
    }
  }
  return { before, after, label: label || "Trip details" };
}

export function reverseEdit(step: PersonalEdit, current: Trip) {
  if (changedRecords(step.before.travelers, step.after.travelers).size) throw new EditConflict();
  const expected = structuredClone(step.after);
  const target = structuredClone(step.before);
  // A previous personal Undo or Redo can have issued fresh revisions for the
  // exact same values. Match content before adopting the current revision.
  for (const key of collections) {
    const rows = new Map<string, RecordRow>(current[key].map((r) => [r.id, r]));
    const changed = changedRecords<RecordRow>(expected[key], target[key]);
    const previous = new Map<string, RecordRow>(target[key].map((r) => [r.id, r]));
    for (const row of expected[key]) {
      const saved = rows.get(row.id);
      if (saved && sameRecord(row, saved)) row.revision = saved.revision;
      else if (changed.has(row.id)) throw new EditConflict();
      if (!changed.has(row.id)) previous.get(row.id)!.revision = row.revision;
    }
  }
  try {
    return mergeEdit(expected, target, current);
  } catch {
    // Restoring a row can also invalidate a later reference or connection.
    throw new EditConflict();
  }
}
