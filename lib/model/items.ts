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
import { conflictsOf, type Placed } from "./conflicts";
import { calendarDays, dayAt, dayIn, zoneToKeep } from "./days";
import { isTimedLeg, transportFor, modeOf, type TimedLeg, timedLegs } from "./transport";
import { attendees, ideaPeople, passengers, pathFor, samePeople } from "./people";
import { type TravelerId, type ActivityId } from "./ids";
import {
  type ActivityItem,
  type AgendaItem,
  type Category,
  type IdeaItem,
  type Item,
  type LegItem,
  type PlacedActivity,
  type SavedActivity,
  type StayItem,
  type TimedItem,
  type TimedVisit,
  type TimeRange,
  type Trip,
  type VisitItem,
} from "./schema";
import {
  clockFields,
  differentTicketTime,
  fitsSeparatePlans,
  instantAt,
  localEndpoint,
  timeOverlaps,
} from "./time";
import { differentStayDates, leadPlaceToStay, staysFor, stayStatus } from "./trip";
import { firstOf, sure } from "../sure";

export function activityVisit(visit: TimedVisit) {
  return !visit.holds && !visit.parentId;
}

export function areaLabel(region?: string, subRegion?: string) {
  return [region, subRegion].filter(Boolean).join(" · ");
}

const nameKey = (name = "") => name.trim().toLowerCase();
export const sameName = (a?: string, b?: string) => nameKey(a) === nameKey(b);
/** Each name once, as it was written first. */
const byName = (names: string[]) =>
  [...new Map(names.map((name) => [nameKey(name), name] as const).reverse()).values()].toSorted((a, b) =>
    a.localeCompare(b),
  );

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

function legItem(
  t: Trip,
  leg: TimedLeg,
  time: TimeRange,
  attendeeIds: TravelerId[],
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

export function agendaItems(
  t: Trip,
  travelerId?: TravelerId,
  follows?: TravelerId,
  own?: TravelClock,
): AgendaItem[] {
  const paths = new Map(
    t.separatePlans.flatMap((separatePlans) => separatePlans.paths.map((path) => [path.id, path])),
  );
  const pathOf = ({ pathId }: TimedVisit) => (pathId ? paths.get(pathId) : undefined);
  const attendance = new Map<Placed["id"], TravelerId[]>([
    ...t.visits.map((v) => [v.id, attendees(t, v, pathOf(v))] as const),
    ...timedLegs(t).map((l) => [l.id, passengers(t, l)] as const),
  ]);
  const visibleVisits = travelerId
    ? t.visits.filter((v) => !v.pathId || sure(attendance.get(v.id)).includes(travelerId))
    : t.visits;
  const shared = own ?? travelClock(t);
  const sharedKey = JSON.stringify(shared);
  const clocks = new Map(
    [...new Set([...t.travelers.map((p) => p.id), ...(travelerId ? [travelerId] : [])])]
      .map((id) => [id, travelClock(t, id)] as const)
      .filter(([, clock]) => JSON.stringify(clock) !== sharedKey),
  );
  const clockOf = (person?: TravelerId) => (person && clocks.get(person)) || shared;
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
  function zoneOf(v: TimedVisit, people: TravelerId[]) {
    const zoneFor = (person?: TravelerId) =>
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
    .map((leg) => ({ id: leg.id, time: calendarTime(shared, leg.time), leg }));
  const timesFor = (id: Placed["id"]) =>
    new Map(
      [...projected].flatMap(([person, schedule]) => {
        const time = schedule.get(id);
        return time ? [[person, time] as const] : [];
      }),
    );
  const placing = ({ id, ...plan }: Pick<Placed, "id" | "time" | "parentId" | "individual">): Placed => ({
    id,
    ...plan,
    people: new Set(travelerId ? [travelerId] : attendance.get(id)),
    timeFor: timesFor(id),
  });
  const conflictIds = conflictsOf([
    ...visibleVisits.map(({ id, time, parentId, pathId }) =>
      placing({ id, time, parentId, individual: !!pathId && paths.has(pathId) }),
    ),
    ...rides.map(({ id, time, leg }) => placing({ id, time, individual: !!leg.travelerIds })),
  ]);
  const conflicts = (id: Placed["id"]) => {
    const ids = conflictIds.get(id) ?? [];
    return { conflict: ids.length > 0, conflictIds: ids };
  };
  const saved = new Map(t.activities.map((a) => [a.id, libraryItem(t, a)]));
  const base = (id: ActivityId) => ({ ...sure(saved.get(id)) });
  const times = new Map(t.visits.map((v) => [v.id, v.time]));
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
        date: p.kind === "day" ? p.date : clockFields(sure(times.get(p.parentId))).date,
        parentId: p.kind === "parent" ? p.parentId : undefined,
        attendeeIds: ideaPeople(i),
        ...(zone && { agendaZone: zone }),
        ...(kept && { day: dayIn(p.date, kept) }),
      };
    });
  const visits = visibleVisits.map((v): VisitItem => {
    const p = v.plan;
    const aid = p.kind === "activity" ? p.activityId : p.primaryActivityId || firstOf(p.candidateActivityIds);
    const path = pathOf(v);
    const attendeeIds = sure(attendance.get(v.id));
    const separatePlans = t.separatePlans.find((s) => timeOverlaps(s.time, v.time));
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
      ...legItem(t, leg, time, sure(attendance.get(id)), conflicts(id)),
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

/** What the itinerary calls a plan, without laying the whole trip out. */
export function planName({ visits, dayIdeas, stays, activities }: Trip, id: string) {
  const nameOf = (activityId?: ActivityId) => activities.find((a) => a.id === activityId)?.name;
  const stay = stays.find((s) => s.id === id);
  if (stay) return stay.primaryActivityId ? nameOf(stay.primaryActivityId) : stayStatus(stay);
  const plan = visits.find((v) => v.id === id)?.plan;
  if (plan?.kind === "choice") return plan.label;
  return nameOf(plan?.activityId ?? dayIdeas.find((i) => i.id === id)?.activityId);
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
