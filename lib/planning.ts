import {
  addDays,
  agendaItems,
  clockFields,
  collections,
  daysBetween,
  flightLandings,
  instantAt,
  zoneAtInstant,
  zoneForClock,
  libraryItem,
  makeRange,
  newId,
  newRow,
  reusableActivities,
  shiftRange,
  validateTrip,
  type Collection,
  type Item,
  type Trip,
  type TimeRange,
  type TimedVisit,
} from "./model";

const tripDetailKeys = [
  "title",
  "destination",
  "startDate",
  "endDate",
  "timeZone",
] as const;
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
    const flight = landings.includes(previous.end);
    const localTransport = Boolean(previous.start.localZone);
    const fixed =
      flight ||
      localTransport ||
      ("bookings" in record &&
        record.bookings.length > 0 &&
        (changedFlights ||
          landings.length > 0 ||
          record.bookings.some((b) => b.ticketTime)));
    if (fixed) {
      const zone = zoneAtInstant(
        trip.timeZone,
        landings,
        previous.start.instant,
      );
      if (!flight && "bookings" in record) {
        for (const booking of record.bookings)
          booking.ticketTime ??= structuredClone(previous);
      }
      record.time = {
        ...previous,
        start: { ...previous.start, zone },
        end: flight || localTransport ? previous.end : { ...previous.end, zone },
        displayDay:
          zone === previous.start.zone ? previous.displayDay : undefined,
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
  if (stable(flightLandings(before)) !== stable(flightLandings(next)))
    applyTravelClocks(next, true);
  return next;
}

const clean = (s?: string) => s?.trim() || "";
function named(t: Trip, collection: "regions" | "categories", name: string) {
  const existing = t[collection].find(
    (r) => r.name.toLowerCase() === name.trim().toLowerCase(),
  );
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
  if (pathId && !paths.some((path) => path.id === pathId))
    throw Error("This path is no longer available.");
  for (const path of paths) {
    if (path.id === pathId) {
      if (!path.visitIds.includes(visitId)) path.visitIds.push(visitId);
    } else if (path.visitIds.includes(visitId)) {
      path.visitIds = path.visitIds.filter((id) => id !== visitId);
    }
  }
}
function rememberConfirmation(visit: TimedVisit) {
  if (!visit.flightTime)
    for (const booking of visit.bookings)
      booking.ticketTime ??= structuredClone(visit.time);
}
function moveBlock(t: Trip, id: string, next: TimeRange) {
  const b = t.blocks.find((r) => r.id === id)!;
  const delta =
    Date.parse(next.start.instant) - Date.parse(b.time.start.instant);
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
function moveRange(
  range: TimeRange,
  day: string,
  time: string,
  zone: string,
): TimeRange {
  const target = makeRange(day, time, null, zone);
  const shifted = shiftRange(
    range,
    Date.parse(target.start.instant) - Date.parse(range.start.instant),
  );
  shifted.start.zone = zone;
  if (!range.start.localZone && range.start.zone === range.end.zone)
    shifted.end.zone = zone;
  shifted.displayDay = target.displayDay;
  return shifted;
}

export function moveSplit(trip: Trip, id: string, day: string, time: string) {
  const next = structuredClone(trip);
  const split = next.splits.find((entry) => entry.id === id);
  if (!split) throw Error("This split is no longer available.");

  const visitIds = new Set(split.paths.flatMap((path) => path.visitIds));
  const visits = next.visits.filter((visit) => visitIds.has(visit.id));
  const movedEnds = new Set(visits.map((visit) => visit.time.end));
  const landings = flightLandings(next).filter((end) => !movedEnds.has(end));
  const zone = zoneForClock(next, day, time, landings);
  const shifted = moveRange(split.time, day, time, zone);
  if (clockFields(shifted).time !== time)
    throw Error("Choose a start time that exists on this date.");

  const delta =
    Date.parse(shifted.start.instant) - Date.parse(split.time.start.instant);
  if (
    !delta &&
    zone === split.time.start.zone &&
    shifted.displayDay === split.time.displayDay
  )
    return next;

  split.time = shifted;
  for (const visit of visits) {
    for (const booking of visit.bookings) {
      if (!visit.flightTime) booking.ticketTime ??= structuredClone(visit.time);
    }
    const time = shiftRange(visit.time, delta);
    time.start.zone = zone;
    if (!visit.route) time.end.zone = zone;
    delete time.displayDay;
    if (clockFields(time).date !== day) time.displayDay = day;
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
  if (clockFields(time).endTime !== endTime)
    throw Error("Choose an end time that exists on this date.");
  const next = {
    ...trip,
    splits: trip.splits.map((entry) => (entry.id === id ? { ...entry, time } : entry)),
  };
  validateTrip(next);
  return next;
}

export function applyItem(trip: Trip, draft: Item): Trip {
  const t = structuredClone(trip);
  if (draft.kind === "block") {
    if (!draft.date || !draft.time || !draft.endTime || !clean(draft.region))
      throw Error("Enter the region, date, start and end.");
    const time = makeRange(
      draft.date,
      draft.time,
      draft.endTime,
      zoneForClock(t, draft.date, draft.time),
    );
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
  const reusable = a
    ? undefined
    : reusableActivities(t).find((entry) => entry.id === draft.activityId);
  const choice = !!draft.options?.length;
  // Editing a choice changes the slot label. Its candidate places have their own identities.
  const reuseMode =
    a?.kind === "transport" &&
    draft.id !== a.id &&
    draft.category === "transport" &&
    draft.date &&
    !choice;
  // Scheduling a saved idea must never write stale research back to its row.
  const savedVisit = a && draft.date && (a.kind === "activity" || a.kind === "food");
  if ((!choice || !a) && !reuseMode && !savedVisit) {
    const fields = {
      name: draft.title.trim(),
      kind: draft.category,
      subcategory: draft.subcategory || undefined,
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
    const selectedPath =
      draft.pathId === undefined ? original?.pathId : draft.pathId;
    setVisitPath(
      t,
      entryId,
      draft.date && draft.time && draft.category !== "hotel"
        ? selectedPath
        : null,
    );
  }
  if (!draft.date) return finishTravelEdit(trip, t);
  const row = newRow(t, entryId);
  if (draft.category === "hotel") {
    t.stays.push({
      ...row,
      activityId: source.id,
      checkIn: draft.date,
      checkOut: draft.endDate || addDays(draft.date, 1),
      notes: draft.notes,
      bookings: draft.booked
        ? [{ activityId: source.id, reference: draft.bookingReference }]
        : [],
    });
    return finishTravelEdit(trip, t);
  }
  if (!draft.time) {
    if (original?.booked)
      throw Error("Keep a time for this booking or remove the booking first.");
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
  for (const o of [
    ...(draft.options ?? []),
    ...(draft.libraryOnlyOptions ?? []),
  ]) {
    if (!o.title.trim()) throw Error("Give each alternative a name.");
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
    draft.bookedActivityId ||
    draft.primaryOptionId ||
    (ids.length ? ids[0] : source.id);
  const flight =
    draft.category === "transport" &&
    source.subcategory === "Flight" &&
    !!draft.route &&
    !choice;
  const localTransport = draft.category === "transport" && !!draft.route && !choice;
  const existingVisit = trip.visits.find((visit) => visit.id === draft.id);
  const bookings: TimedVisit["bookings"] = (
    choice ? Boolean(draft.bookedActivityId) : draft.booked
  )
    ? [
        {
          activityId: bookedActivityId,
          reference: draft.bookingReference,
          ticketTime: flight
            ? undefined
            : localTransport
              ? existingVisit?.bookings.find((b) => b.activityId === bookedActivityId)?.ticketTime ??
                draft.ticketTime
              : draft.ticketTime,
        },
      ]
    : [];
  if (choice) {
    // The booking editor edits the first reservation. Keep other retained candidates’ reservations.
    for (const booking of draft.optionBookings ??
      original?.optionBookings?.slice(1) ??
      []) {
      if (
        ids.includes(booking.activityId) &&
        booking.activityId !== draft.bookedActivityId
      )
        bookings.push({ ...booking });
    }
  }
  const sameClocks =
    original?.time === draft.time && original.endTime === draft.endTime;
  const landings = flightLandings(t);
  const zone = zoneForClock(t, draft.date, draft.time);
  const ticket = draft.useTicketTime ? draft.ticketTime : undefined;
  const ticketZone =
    ticket && zoneAtInstant(t.timeZone, landings, ticket.start.instant);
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
      const previous = existingVisit?.bookings.find(b => b.activityId === booking.activityId);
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
    flightTime: flight
      ? (unchangedFlightTimes ? existingVisit?.flightTime : undefined) ?? draft.ticketTime
      : undefined,
    plan,
    ...(draft.category === "transport" && !choice && draft.route
      ? { route: draft.route }
      : {}),
    regionBlockId: draft.blockId || null,
    time,
    notes: draft.notes,
    bookings,
  });
  return finishTravelEdit(trip, t);
}
export function moveEntry(
  trip: Trip,
  id: string,
  date: string,
  time?: string,
  blockId?: string,
  pathId?: string,
): Trip {
  const t = structuredClone(trip);
  const b = t.blocks.find((b) => b.id === id),
    v = t.visits.find((v) => v.id === id),
    s = t.stays.find((s) => s.id === id);
  if (
    pathId &&
    (!time ||
      blockId ||
      b ||
      s ||
      t.activities.some((a) => a.id === id && a.kind === "hotel"))
  )
    throw Error("Only timed visits can be placed on a group path.");
  if ((v || b) && time) {
    const landings = flightLandings(t, v?.id);
    const shifted = moveRange(
      (v || b)!.time,
      date,
      time,
      zoneForClock(t, date, time, landings),
    );
    if (v?.flightTime) shifted.end.zone = v.flightTime.end.zone;
    if (b) moveBlock(t, id, shifted);
    else if (v) {
      rememberConfirmation(v);
      v.time = shifted;
      v.regionBlockId = blockId ?? null;
      if (pathId || blockId) setVisitPath(t, id, pathId ?? null);
    }
    return finishTravelEdit(trip, t);
  }
  if (b) throw Error("Drop a region onto a time on the agenda.");
  if (s) {
    const nights = daysBetween(s.checkIn, s.checkOut);
    s.checkIn = date;
    s.checkOut = addDays(date, nights);
    return finishTravelEdit(trip, t);
  }
  const a =
    reusableActivities(t).find((a) => a.id === id) ??
    t.activities.find((a) => a.id === id);
  const item = a ? libraryItem(t, a) : agendaItems(t).find((i) => i.id === id);
  if (!item) throw Error("This activity is no longer available.");
  if (
    v &&
    !time &&
    (v.bookings.length || v.plan.kind === "choice" || v.notes || v.route)
  )
    throw Error(
      "Use the visit editor to change the placement of a booked visit or a visit with notes or alternatives.",
    );
  let endTime: string | null = null;
  if (pathId && time && item.suggestedDuration === undefined) {
    const split = trip.splits.find((s) => s.paths.some((p) => p.id === pathId));
    const defaultRange = makeRange(
      date,
      time,
      null,
      zoneForClock(trip, date, time),
    );
    if (
      split &&
      Date.parse(defaultRange.end.instant) > Date.parse(split.time.end.instant)
    )
      endTime = clockFields(split.time).endTime;
  }
  return applyItem(trip, {
    ...item,
    date,
    time: time || null,
    endTime,
    notes: item.kind === "activity" ? "" : item.notes,
    blockId: blockId || null,
    pathId: pathId ?? item.pathId,
  });
}
export function deleteEntry(trip: Trip, id: string) {
  const t = structuredClone(trip);
  const b = t.blocks.find((b) => b.id === id);
  if (b) {
    for (const i of t.dayIdeas)
      if (i.placement.kind === "region" && i.placement.blockId === id)
        i.placement = { kind: "day", date: clockFields(b.time).date };
    for (const v of t.visits)
      if (v.regionBlockId === id) v.regionBlockId = null;
    t.blocks = t.blocks.filter((b) => b.id !== id);
  } else if (t.activities.some((a) => a.id === id)) {
    if (
      t.dayIdeas.some((i) => i.activityId === id) ||
      t.stays.some((s) => s.activityId === id) ||
      t.visits.some((v) =>
        v.plan.kind === "choice"
          ? v.plan.candidateActivityIds.includes(id)
          : v.plan.activityId === id,
      )
    )
      throw Error(
        "Remove its planned visits and suggestions before deleting this activity.",
      );
    t.activities = t.activities.filter((a) => a.id !== id);
  } else {
    removePlacement(t, id);
    setVisitPath(t, id, null);
  }
  return finishTravelEdit(trip, t);
}
function stable(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
  if (value && typeof value === "object")
    return (
      "{" +
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => JSON.stringify(k) + ":" + stable(v))
        .join(",") +
      "}"
    );
  return JSON.stringify(value);
}
export class EditConflict extends Error {
  constructor() {
    super(
      "This plan changed in another session. Reopen the item to review the latest version.",
    );
  }
}
export function mergeEdit(base: Trip, next: Trip, latest: Trip): Trip {
  if (base.id !== next.id || latest.id !== next.id) throw new EditConflict();
  const result = structuredClone(latest);
  if (base.timeZone !== latest.timeZone) throw new EditConflict();
  const originalLandings = stable(flightLandings(base));
  const changesClock = originalLandings !== stable(flightLandings(next));
  const concurrentClock = originalLandings !== stable(flightLandings(latest));
  if (
    (changesClock &&
      timedCollections.some(
        (key) => stable(base[key]) !== stable(latest[key]),
      )) ||
    (concurrentClock &&
      timedCollections.some((key) => stable(base[key]) !== stable(next[key])))
  )
    throw new EditConflict();
  if (
    base.timeZone !== next.timeZone &&
    timedCollections.some((key) =>
      latest[key].some(
        (record) => !base[key].some((previous) => previous.id === record.id),
      ),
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
    if (changed && changed.time.start.instant === block.time.start.instant)
      continue;
    const children = (t: Trip) =>
      t.visits
        .filter((v) => v.regionBlockId === block.id)
        .map((v) => [v.id, v.revision])
        .sort();
    if (stable(children(base)) !== stable(children(latest)))
      throw new EditConflict();
  }
  for (const key of collections) {
    const rows = result[key] as Trip[Collection][number][];
    for (const previous of base[key]) {
      const edited = next[key].find((r) => r.id === previous.id);
      if (
        edited &&
        stable({ ...previous, revision: 0 }) ===
          stable({ ...edited, revision: 0 })
      )
        continue;
      const index = rows.findIndex((r) => r.id === previous.id);
      if (index < 0 || rows[index].revision !== previous.revision)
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
  return result;
}
