/** Adding, editing, moving and deleting single plans and saved activities. */
import { defaultGuests } from "../accommodation";
import {
  activityVisit,
  addDays,
  agendaItems,
  clockFields,
  daysBetween,
  fitsSplit,
  inZone,
  isPlacedActivity,
  type ItemDraft,
  libraryItem,
  makeRange,
  newId,
  newRow,
  pathFor,
  reusableActivities,
  shiftRange,
  stayOptions,
  type PlacedActivity,
  type TimedVisit,
  type TimeRange,
  travelClock,
  type Trip,
  visitPath,
  zoneAtInstant,
  zoneForClock,
} from "../model";
import { setVisitPath } from "./attendance";
import { finishTravelEdit, moveRange } from "./clocks";
import { clean, findOrAddRegion, rememberConfirmation, removePlacement } from "./records";
import { preserveReservations, saveStay } from "./stays";

/** Moves the visits inside a parent activity as far as its start moved. */
function moveInside(t: Trip, id: string, before: TimeRange, after: TimeRange) {
  const delta = Date.parse(after.start.instant) - Date.parse(before.start.instant);
  const clock = travelClock(t);
  for (const v of t.visits) {
    if (v.parentId !== id || !delta) continue;
    rememberConfirmation(v);
    const shifted = shiftRange(v.time, delta);
    const zone = zoneAtInstant(clock, shifted.start.instant);
    if (zone !== shifted.start.zone) delete shifted.displayDay;
    shifted.start.zone = zone;
    if (!v.route) shifted.end.zone = zone;
    v.time = shifted;
  }
}

/** Whether something inside a parent activity can go back to being unplanned. Bookings and options would be lost. */
export const canUnplan = (item: PlacedActivity) => !item.booked && !(item.kind === "visit" && item.options);

/** Takes everything out of a parent activity, onto the calendar or back to the unplanned activities. */
function emptyParent(t: Trip, id: string, time: TimeRange, inside: ItemDraft["inside"] = "keep") {
  const { date } = clockFields(time);
  const unplanned = new Set(
    inside === "keep"
      ? []
      : agendaItems(t)
          .filter(isPlacedActivity)
          .filter((item) => item.parentId === id && canUnplan(item))
          .map((item) => item.id),
  );
  t.dayIdeas = t.dayIdeas.filter((i) => {
    if (i.placement.kind !== "parent" || i.placement.parentId !== id) return true;
    i.placement = { kind: "day", date };
    return !unplanned.has(i.id);
  });
  t.visits = t.visits.filter((v) => {
    if (v.parentId !== id) return true;
    delete v.parentId;
    return !unplanned.has(v.id);
  });
}

export function applyItem(trip: Trip, draft: ItemDraft, travelerId?: string): Trip {
  const t = structuredClone(trip);
  if (draft.holds && (!draft.date || !draft.time)) throw Error("Give a parent activity a start and an end.");
  if (draft.holds && draft.pathId)
    throw Error("Share this visit with everyone before making it a parent activity.");
  const planned = agendaItems(trip).find((i) => i.id === draft.id);
  const original: ItemDraft | undefined = planned;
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
      regionId: clean(draft.region) ? findOrAddRegion(t, draft.region!) : null,
    };
    if (a) Object.assign(a, fields);
    else {
      a = { ...newRow(t, reusable?.id), ...fields };
      if (!choice) t.activities.push(a);
    }
  }
  const source = a!;
  const entryId = original?.id ?? newId();
  const parent = trip.visits.find((v) => v.id === original?.id && v.holds);
  if (parent && !draft.holds) emptyParent(t, parent.id, parent.time, draft.inside);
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
      placement: draft.parentId
        ? { kind: "parent", parentId: draft.parentId }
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
  const bookedActivityId = draft.bookedActivityId || draft.primaryOptionId || (ids[0] ?? source.id);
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
  const clock = travelClock(t);
  const zone = zoneForClock(clock, draft.date, draft.time);
  let ticket = draft.useTicketTime ? draft.ticketTime : undefined;
  if (ticket && !localTransport && !draft.ticketZoneChosen) {
    // Entered in the writer's own zone, without choosing it. The day and hours are what counts.
    const { date, time } = clockFields(ticket);
    ticket = inZone(ticket, zoneForClock(clock, date, time));
  }
  const ticketZone = ticket && zoneAtInstant(clock, ticket.start.instant);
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
      if (!localTransport && booking.activityId === bookedActivityId) {
        // Unless it was entered again, a confirmation stays exactly as it was saved.
        booking.ticketTime = ticket ?? previous?.ticketTime ?? booking.ticketTime;
        booking.zoneChosen =
          (previous && !ticket ? previous.zoneChosen : draft.ticketZoneChosen) || undefined;
      }
      booking.ticketTime ??= structuredClone(previous?.ticketTime ?? (previous ? existingVisit!.time : time));
    }
  }
  const unchangedFlightTimes =
    time.start.instant === existingVisit?.time.start.instant &&
    time.end.instant === existingVisit.time.end.instant &&
    time.start.localZone === (planned?.kind === "visit" ? planned.departure?.zone : undefined) &&
    time.end.zone === existingVisit.time.end.zone;
  if (parent && draft.holds) moveInside(t, entryId, parent.time, time);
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
    ...(draft.holds ? { holds: true } : {}),
    ...(draft.parentId ? { parentId: draft.parentId } : {}),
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
  parentId?: string,
  pathId?: string,
  travelerId?: string,
): Trip {
  const t = structuredClone(trip);
  const v = t.visits.find((v) => v.id === id),
    s = t.stays.find((s) => s.id === id);
  if (
    pathId &&
    (!time || parentId || v?.holds || s || t.activities.some((a) => a.id === id && a.kind === "hotel"))
  )
    throw Error("Only timed visits can be placed on a group path.");
  if (v && time) {
    const clock = travelClock(t, undefined, new Set([v.id]));
    const shifted = moveRange(v.time, date, time, v.time.start.localZone ?? zoneForClock(clock, date, time));
    if (v.route && parentId) throw Error("Move transport to the main agenda.");
    if (v.holds && parentId) throw Error("Move a parent activity to the main agenda.");
    if (v.flightTime) shifted.end.zone = v.time.end.zone;
    rememberConfirmation(v);
    if (v.holds) moveInside(t, id, v.time, shifted);
    v.time = shifted;
    if (!v.holds) {
      if (parentId) v.parentId = parentId;
      else delete v.parentId;
      if (pathId || parentId) {
        if (parentId && visitPath(t, id))
          throw Error("Share this visit with everyone before adding it to a parent activity.");
        setVisitPath(t, id, pathId ?? null);
        delete v.attendance;
      }
    }
    return finishTravelEdit(trip, t);
  }
  if (v?.holds) throw Error("Drop a parent activity onto a time on the agenda.");
  if (s) {
    const nights = daysBetween(s.checkIn, s.checkOut);
    preserveReservations(s, s);
    s.checkIn = date;
    s.checkOut = addDays(date, nights);
    return finishTravelEdit(trip, t);
  }
  const a = reusableActivities(t).find((a) => a.id === id) ?? t.activities.find((a) => a.id === id);
  const item: ItemDraft | undefined = a ? libraryItem(t, a) : agendaItems(t).find((i) => i.id === id);
  if (!item) throw Error("This activity is no longer available.");
  if (v && !time && (v.bookings.length || v.plan.kind === "choice" || v.notes || v.route))
    throw Error(
      "Use the visit editor to change the placement of a booked visit or a visit with notes or options.",
    );
  let endTime: string | null = null;
  if (pathId && time && item.suggestedDuration === undefined) {
    const split = trip.splits.find((s) => s.paths.some((p) => p.id === pathId));
    const defaultRange = makeRange(date, time, null, zoneForClock(travelClock(trip), date, time));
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
      parentId,
      pathId: pathId ?? item.pathId,
    },
    travelerId,
  );
}

/** Changes when a plan starts. Its end stays, and so do the visits inside a parent activity. */
export function startEntry(trip: Trip, id: string, time: string): Trip {
  const item = agendaItems(trip).find((i) => i.id === id);
  if (item?.kind !== "visit") throw Error("This plan is no longer available.");
  if (!item.holds) return applyItem(trip, { ...item, time });
  const t = structuredClone(trip);
  const visit = t.visits.find((v) => v.id === id)!;
  rememberConfirmation(visit);
  visit.time = makeRange(item.date, time, item.endTime, zoneForClock(travelClock(t), item.date, time));
  return finishTravelEdit(trip, t);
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
  }
  return finishTravelEdit(trip, t);
}
