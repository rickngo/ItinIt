import {
  bookingZoneKept,
  calendarTime,
  fixedByBooking,
  landsEarlier,
  type TravelClock,
  travelClock,
  zoneAtInstant,
  zoneForClock,
} from "./clock";
import { calendarDays, dayAt, dayIn, zoneToKeep } from "./days";
import { isTimedLeg, transportFor, modeOf, type TimedLeg, timedLegs } from "./transport";
import { attendees, ideaPeople, passengers, pathFor, samePeople } from "./people";
import type {
  ActivityItem,
  AgendaItem,
  Category,
  IdeaItem,
  Item,
  LegItem,
  PlacedActivity,
  SavedActivity,
  StayItem,
  TimedItem,
  TimedVisit,
  TimeRange,
  Trip,
  VisitItem,
} from "./schema";
import { clockFields, differentTicketTime, fitsSeparatePlans, instantAt, localEndpoint } from "./time";
import { differentStayDates, leadPlaceToStay, staysFor, stayStatus } from "./trip";

export function activityVisit(visit: TimedVisit) {
  return !visit.holds && !visit.parentId;
}

export function areaLabel(region?: string, subRegion?: string) {
  return [region, subRegion].filter(Boolean).join(" · ");
}

export const sameName = (a = "", b = "") => a.trim().toLowerCase() === b.trim().toLowerCase();
const byName = (names: string[]) =>
  names
    .filter((name, i) => names.findIndex((other) => sameName(other, name)) === i)
    .toSorted((a, b) => a.localeCompare(b));

export function regionNames(trip: Pick<Trip, "activities">) {
  return byName(trip.activities.flatMap((a) => a.region ?? []));
}

export function subRegionNames(trip: Trip, region: string) {
  return byName(
    trip.activities.flatMap((a) => (a.subRegion && sameName(a.region, region) ? a.subRegion : [])),
  );
}

export function subcategoryNames({ activities }: Pick<Trip, "activities">, kind: Category) {
  return byName(activities.flatMap((a) => (a.kind === kind && a.subcategory) || []));
}

export function leavesSubRegion(trip: Trip, subRegion: string, from: string, to: string) {
  if (!subRegion.trim() || !from.trim() || sameName(from, to)) return false;
  return !subRegionNames(trip, to).some((name) => sameName(name, subRegion));
}

export function libraryItem(t: Trip, a: SavedActivity): ActivityItem {
  return {
    id: a.id,
    activityId: a.id,
    kind: "activity",
    title: a.name,
    policyIn: a.policyIn,
    policyOut: a.policyOut,
    nightlyPrice: a.nightlyPrice,
    cancellationPolicy: a.cancellationPolicy,
    category: a.kind,
    subcategory: a.subcategory,
    subRegion: a.subRegion,
    suggestedDuration: a.suggestedDuration,
    itineraryOnly: a.itineraryOnly,
    location: a.address || "",
    notes: a.notes || "",
    activityNotes: a.notes || "",
    url: a.website || "",
    region: a.region ?? "",
    date: null,
    time: null,
    endTime: null,
    booked: false,
  };
}

function dayAndTime(range: TimeRange): [string, string, string] {
  const { date, time } = clockFields(range);
  return [date, time, range.start.zone];
}

function onClock(range: TimeRange, zone: string): TimeRange {
  if (range.start.zone === zone) return range;
  const { date, time, endTime } = clockFields(range);
  return {
    ...range,
    start: { instant: instantAt(date, time, zone), zone },
    end: { instant: instantAt(date, endTime, zone), zone },
  };
}

type Placed = { id: string; time: TimeRange; parentId?: string; individual: boolean };

function legItem(
  t: Trip,
  leg: TimedLeg,
  time: TimeRange,
  attendeeIds: string[],
  conflicts: Pick<LegItem, "conflict" | "conflictIds">,
): LegItem {
  const mode = modeOf(t, leg);
  const { booking, route } = leg;
  const { start, end } = leg.time;
  const ticket = booking && (booking.ticketTime ?? leg.time);
  return {
    id: leg.id,
    kind: "leg",
    category: "transport",
    title: mode.name,
    subcategory: mode.type,
    activityNotes: mode.notes ?? "",
    url: mode.website ?? "",
    notes: leg.notes ?? "",
    ...clockFields(time),
    agendaZone: time.start.zone,
    departure: start,
    arrival: end,
    landing: mode.type === "Flight" ? end : undefined,
    route,
    attendeeIds,
    unusualAttendance: !!leg.travelerIds,
    booked: !!booking,
    bookingReference: booking?.reference,
    ticketTime: ticket,
    mismatchedBookings:
      booking && ticket && differentTicketTime(ticket, leg.time) ? [{ ...booking, ticketTime: ticket }] : [],
    ...conflicts,
  };
}

/** The day it stands on, which on a date that comes twice is more than its date. */
export const dayOf = (item: { date: string; day?: string }) => item.day ?? item.date;

export function agendaItems(t: Trip, travelerId?: string, follows?: string, own?: TravelClock): AgendaItem[] {
  // Every plan is compared with every other one, so read each time once.
  const spans = new Map<TimeRange, [number, number]>();
  const span = (t: TimeRange) => {
    let known = spans.get(t);
    if (!known) spans.set(t, (known = [Date.parse(t.start.instant), Date.parse(t.end.instant)]));
    return known;
  };
  const overlaps = (a: TimeRange, b: TimeRange) => span(a)[0] < span(b)[1] && span(b)[0] < span(a)[1];
  const paths = new Map(
    t.separatePlans.flatMap((separatePlans) => separatePlans.paths.map((path) => [path.id, path])),
  );
  const pathOf = ({ pathId }: TimedVisit) => (pathId ? paths.get(pathId) : undefined);
  const attendance = new Map([
    ...t.visits.map((v) => [v.id, attendees(t, v, pathOf(v))] as const),
    ...timedLegs(t).map((l) => [l.id, passengers(t, l)] as const),
  ]);
  const visibleVisits = travelerId
    ? t.visits.filter((v) => !v.pathId || attendance.get(v.id)!.includes(travelerId))
    : t.visits;
  const shared = own ?? travelClock(t);
  const sharedKey = JSON.stringify(shared);
  const clocks = new Map(
    [...new Set([...t.travelers.map((p) => p.id), ...(travelerId ? [travelerId] : [])])]
      .map((id) => [id, travelClock(t, id)] as const)
      .filter(([, clock]) => JSON.stringify(clock) !== sharedKey),
  );
  const clockOf = (person?: string) => (person && clocks.get(person)) || shared;
  const viewed = own ?? clockOf(travelerId ?? follows);
  const days = viewed.changes.some(landsEarlier) ? calendarDays(viewed, t) : [];
  const onDay = (date: string, instant: string) => {
    const { day } = dayAt(days, date, instant);
    return day === date ? {} : { day };
  };
  const fixed = new Set(visibleVisits.filter(fixedByBooking));
  function onOneClock(clock: TravelClock) {
    const schedule = new Map<string, TimeRange>();
    for (const v of visibleVisits) {
      if (fixed.has(v) || !activityVisit(v)) continue;
      const time = onClock(v.time, zoneForClock(clock, ...dayAndTime(v.time)));
      if (time !== v.time) schedule.set(v.id, time);
    }
    return schedule;
  }
  const projected = new Map(
    [...clocks]
      .filter(([person]) => !travelerId || person === travelerId)
      .map(([person, clock]) => [person, onOneClock(clock)] as const),
  );
  function zoneOf(v: TimedVisit, people: string[]) {
    const zoneFor = (person?: string) =>
      fixed.has(v)
        ? zoneAtInstant(clockOf(person), v.time.start.instant)
        : zoneForClock(clockOf(person), ...dayAndTime(v.time));
    if (travelerId) return zoneFor(travelerId);
    if (!clocks.size || !people.length) return zoneFor();
    if (follows && people.includes(follows)) return zoneFor(follows);
    const zones = people.map(zoneFor);
    const count = (zone: string) => zones.filter((z) => z === zone).length;
    return zones.reduce((best, zone) => (count(zone) > count(best) ? zone : best));
  }
  const rides = transportFor(t, travelerId)
    .flatMap((j) => j.legs.filter(isTimedLeg))
    .map((leg): Placed & { leg: TimedLeg } => ({
      id: leg.id,
      time: calendarTime(shared, leg.time),
      individual: !!leg.travelerIds,
      leg,
    }));
  const placed: Placed[] = [
    ...visibleVisits.map(({ id, time, parentId, pathId }) => ({
      id,
      time,
      parentId,
      individual: !!pathId && paths.has(pathId),
    })),
    ...rides,
  ];
  function visitsOverlap(a: Placed, b: Placed) {
    const common = travelerId
      ? [travelerId]
      : projected.size
        ? attendance.get(a.id)!.filter((id) => attendance.get(b.id)!.includes(id))
        : [];
    if (!common.length) return overlaps(a.time, b.time);
    return common.some((person) => {
      const times = projected.get(person);
      return overlaps(times?.get(a.id) ?? a.time, times?.get(b.id) ?? b.time);
    });
  }
  function conflicts(id: string) {
    const plan = placed.find((p) => p.id === id)!;
    const conflictIds = placed
      .filter(
        (o) =>
          o.id !== id &&
          o.id !== plan.parentId &&
          o.parentId !== id &&
          (!plan.individual ||
            !o.individual ||
            attendance.get(id)!.some((person) => attendance.get(o.id)!.includes(person))) &&
          visitsOverlap(o, plan),
      )
      .map((o) => o.id);
    return { conflict: conflictIds.length > 0, conflictIds };
  }
  const saved = new Map(t.activities.map((a) => [a.id, libraryItem(t, a)]));
  const base = (id: string) => ({ ...saved.get(id)! });
  const dayIdeas = t.dayIdeas
    .filter((i) => !travelerId || (ideaPeople(i)?.includes(travelerId) ?? true))
    .sort((a, b) => a.order - b.order)
    .map((i): IdeaItem => {
      const p = i.placement;
      const { zone } = p.kind === "day" ? p : {};
      const kept = p.kind === "day" && zoneToKeep(days, p.date, zone);
      return {
        ...base(i.activityId),
        id: i.id,
        kind: "idea",
        notes: i.notes || "",
        date: p.kind === "day" ? p.date : clockFields(t.visits.find((v) => v.id === p.parentId)!.time).date,
        parentId: p.kind === "parent" ? p.parentId : undefined,
        attendeeIds: ideaPeople(i),
        ...(zone && { agendaZone: zone }),
        ...(kept && { day: dayIn(p.date, kept) }),
      };
    });
  const visits = visibleVisits.map((v): VisitItem => {
    const p = v.plan;
    const aid = p.kind === "activity" ? p.activityId : p.primaryActivityId || p.candidateActivityIds[0]!;
    const path = pathOf(v);
    const attendeeIds = attendance.get(v.id)!;
    const separatePlans = t.separatePlans.find((s) => overlaps(s.time, v.time));
    const separate = separatePlans && activityVisit(v);
    const usual = separatePlans && travelerId ? pathFor(separatePlans, travelerId) : path;
    const saved = base(aid);
    const agendaZone = zoneOf(v, attendeeIds);
    const own = { start: { ...v.time.start, zone: agendaZone }, end: { ...v.time.end, zone: agendaZone } };
    const time = fixed.has(v) && agendaZone !== v.time.start.zone ? own : v.time;
    const shownTicket = (b: TimedVisit["bookings"][number]) =>
      b.ticketTime && !bookingZoneKept(v, b) ? onClock(b.ticketTime, agendaZone) : b.ticketTime;
    const [booking] = v.bookings;
    return {
      ...saved,
      id: v.id,
      pathId: path?.id,
      attendeeIds,
      unusualAttendance: Boolean(separate && (!usual || !samePeople(attendeeIds, usual.travelerIds))),
      crossing: Boolean(separate && !fitsSeparatePlans(separatePlans.time, v.time)),
      kind: "visit",
      ...clockFields(time),
      ...onDay(clockFields(time).date, time.start.instant),
      agendaZone,
      ticketTime: booking && (shownTicket(booking) ?? time),
      ticketZoneChosen: booking && bookingZoneKept(v, booking),
      notes: v.notes || "",
      booked: !!v.bookings.length,
      mismatchedBookings: v.bookings.flatMap((b) => {
        const ticketTime = b.ticketTime;
        return ticketTime && differentTicketTime(ticketTime, v.time)
          ? [{ ...b, ticketTime: shownTicket(b) ?? ticketTime }]
          : [];
      }),
      bookingReference: v.bookings[0]?.reference,
      bookedActivityId: v.bookings[0]?.activityId,
      holds: v.holds,
      parentId: v.parentId,
      ...conflicts(v.id),
      ...(p.kind === "choice"
        ? {
            title: p.label,
            optionBookings: v.bookings,
            options: p.candidateActivityIds.map((id) => ({
              id,
              title: base(id).title,
            })),
            primaryOptionId: p.primaryActivityId,
          }
        : {}),
    };
  });
  return [
    ...dayIdeas,
    ...visits,
    ...rides.map(({ id, time, leg }) => ({
      ...legItem(t, leg, time, attendance.get(id)!, conflicts(id)),
      ...onDay(localEndpoint(time.start).date, time.start.instant),
    })),
    ...staysFor(t, travelerId).map((s): StayItem => ({
      ...base(leadPlaceToStay(s)),
      activityId: s.primaryActivityId ?? undefined,
      id: s.id,
      kind: "stay",
      comparing: !s.primaryActivityId,
      date: s.checkIn,
      endDate: s.checkOut,
      notes: s.notes || "",
      ...(!s.primaryActivityId ? { title: stayStatus(s), location: "", url: "", region: "" } : {}),
      attendeeIds: s.travelerIds,
      bookingReference: s.bookings.find((b) => b.activityId === s.primaryActivityId)?.reference,
      booked: stayStatus(s) === "Booked",
      reservedStay: differentStayDates(s),
    })),
  ];
}

export function isTimed(item: AgendaItem): item is TimedItem {
  return item.kind === "visit" || item.kind === "leg";
}

/** The parent activity that an item is inside of. */
export const parentOf = (item: AgendaItem) => ("parentId" in item ? item.parentId : undefined);

export function isPlacedActivity(item: AgendaItem): item is PlacedActivity {
  return item.kind === "visit" || item.kind === "idea";
}

export function itemTitle(item: Item): string {
  if (item.kind !== "visit") return item.title;
  const primary = item.options?.find((option) => option.id === item.primaryOptionId);
  return primary?.title.trim() || item.title;
}
