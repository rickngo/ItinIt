/** The entries that the agenda and the Library show, read from a trip. */
import {
  bookingZoneKept,
  fixedByBooking,
  type TravelClock,
  travelClock,
  zoneAtInstant,
  zoneForClock,
} from "./clock";
import { attendees, pathFor, samePeople } from "./people";
import type {
  ActivityItem,
  AgendaItem,
  IdeaItem,
  Item,
  OutingItem,
  PlacedActivity,
  SavedActivity,
  Split,
  StayItem,
  TimedItem,
  TimedVisit,
  TimeRange,
  Trip,
  VisitItem,
} from "./schema";
import { clockFields, differentTicketTime, fitsSplit, instantAt } from "./time";
import { differentStayDates, staysFor, stayStatus } from "./trip";

export function activityVisit(trip: Trip, visit: TimedVisit) {
  const plan = visit.plan;
  return (
    !visit.regionBlockId &&
    !visit.route &&
    (plan.kind === "choice" || trip.activities.find((a) => a.id === plan.activityId)?.kind !== "transport")
  );
}

/** Where something is, as its cards and rows show it. */
export function areaLabel(region?: string, subRegion?: string) {
  return [region, subRegion].filter(Boolean).join(" · ");
}

export function libraryItem(t: Trip, a: SavedActivity): ActivityItem {
  return {
    id: a.id,
    activityId: a.id,
    kind: "activity",
    title: a.name,
    policyIn: a.policyIn,
    policyOut: a.policyOut,
    category: a.kind,
    subcategory: a.subcategory,
    subRegion: a.subRegion,
    suggestedDuration: a.suggestedDuration,
    location: a.address || "",
    notes: a.notes || "",
    activityNotes: a.notes || "",
    url: a.website || "",
    region: t.regions.find((r) => r.id === a.regionId)?.name || "",
    date: null,
    time: null,
    endTime: null,
    booked: false,
  };
}

function dayAndTime(range: TimeRange): [string, string] {
  const { date, time } = clockFields(range);
  return [date, time];
}

/** The same day and hours in another zone, for reading only. */
function onClock(range: TimeRange, zone: string): TimeRange {
  if (range.start.zone === zone) return range;
  const { date, time, endTime } = clockFields(range);
  return {
    ...range,
    start: { instant: instantAt(date, time, zone), zone },
    end: { instant: instantAt(date, endTime, zone), zone },
  };
}

/** Everything on the itinerary, or on one traveler's. Without a traveler, `follows` is whose clock the calendar shows. A view link brings its `own`. */
export function agendaItems(t: Trip, travelerId?: string, follows?: string, own?: TravelClock): AgendaItem[] {
  // Every entry is compared with every other one, so read each time once.
  const spans = new Map<TimeRange, [number, number]>();
  const span = (t: TimeRange) => {
    let known = spans.get(t);
    if (!known) spans.set(t, (known = [Date.parse(t.start.instant), Date.parse(t.end.instant)]));
    return known;
  };
  const overlaps = (a: TimeRange, b: TimeRange) => span(a)[0] < span(b)[1] && span(b)[0] < span(a)[1];
  const visitPaths = new Map<string, Split["paths"][number]>();
  for (const split of t.splits)
    for (const path of split.paths) for (const id of path.visitIds) visitPaths.set(id, path);
  const individual = new Set(t.journeys.flatMap((j) => j.legs.filter((l) => l.travelerIds).map((l) => l.id)));
  const attendance = new Map(t.visits.map((v) => [v.id, attendees(t, v, visitPaths.get(v.id))]));
  const visibleVisits = travelerId
    ? t.visits.filter(
        (v) =>
          (!visitPaths.has(v.id) && !individual.has(v.id)) ||
          visitPaths.get(v.id)?.id === travelerId ||
          attendance.get(v.id)!.includes(travelerId),
      )
    : t.visits;
  // Transport of their own changes the instant of a flexible local visit for
  // that passenger alone. Compare connections against that same clock,
  // including when an editor checks conflicts for the group as a whole.
  const shared = own ?? travelClock(t);
  const sharedKey = JSON.stringify(shared);
  const clocks = new Map(
    [...new Set([...t.travelers.map((p) => p.id), ...(travelerId ? [travelerId] : [])])]
      .map((id) => [id, travelClock(t, id)] as const)
      .filter(([, clock]) => JSON.stringify(clock) !== sharedKey),
  );
  const clockOf = (person?: string) => (person && clocks.get(person)) || shared;
  const fixed = new Set(visibleVisits.filter(fixedByBooking));
  /** When each flexible visit is on one clock, where that differs from the saved time. */
  function onOneClock(clock: TravelClock) {
    const schedule = new Map<string, TimeRange>();
    for (const v of visibleVisits) {
      if (v.route || fixed.has(v) || !activityVisit(t, v)) continue;
      const time = onClock(v.time, zoneForClock(clock, ...dayAndTime(v.time)));
      if (time !== v.time) schedule.set(v.id, time);
    }
    return schedule;
  }
  // Plans saved before all transport changed the clock can still have another zone.
  const together = onOneClock(shared);
  const projected = new Map(
    [...clocks]
      .filter(([person]) => !travelerId || person === travelerId)
      .map(([person, clock]) => [person, onOneClock(clock)] as const),
  );
  /** The zone a visit happens in: the viewer's, or where most of the people at it are. */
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
  function visitsOverlap(a: TimedVisit, b: TimedVisit) {
    const common = travelerId
      ? [travelerId]
      : projected.size
        ? attendance.get(a.id)!.filter((id) => attendance.get(b.id)!.includes(id))
        : [];
    return (common.length ? common : [undefined]).some((person) => {
      const times = (person && projected.get(person)) || together;
      return overlaps(times.get(a.id) ?? a.time, times.get(b.id) ?? b.time);
    });
  }
  const saved = new Map(t.activities.map((a) => [a.id, libraryItem(t, a)]));
  const base = (id: string) => ({ ...saved.get(id)! });
  const regionItems = t.blocks.map((b): OutingItem => {
    const conflictIds = [
      ...t.blocks.filter((o) => o.id !== b.id && overlaps(o.time, b.time)),
      ...visibleVisits.filter((v) => v.regionBlockId !== b.id && overlaps(v.time, b.time)),
    ].map((row) => row.id);
    return {
      id: b.id,
      kind: "block",
      conflict: conflictIds.length > 0,
      conflictIds,
      title: b.title,
      category: "activity",
      location: "",
      region: t.regions.find((r) => r.id === b.regionId)?.name || "",
      notes: "",
      url: "",
      booked: false,
      ...clockFields(b.time),
    };
  });
  const dayIdeas = [...t.dayIdeas]
    .sort((a, b) => a.order - b.order)
    .map((i): IdeaItem => {
      const p = i.placement;
      return {
        ...base(i.activityId),
        id: i.id,
        kind: "idea",
        notes: i.notes || "",
        date: p.kind === "day" ? p.date : regionItems.find((b) => b.id === p.blockId)!.date,
        blockId: p.kind === "region" ? p.blockId : null,
      };
    });
  const visits = visibleVisits.map((v): VisitItem => {
    const p = v.plan;
    const aid = p.kind === "activity" ? p.activityId : p.primaryActivityId || p.candidateActivityIds[0]!;
    const path = visitPaths.get(v.id);
    const attendeeIds = attendance.get(v.id)!;
    const split = t.splits.find((s) => overlaps(s.time, v.time));
    const separate = split && activityVisit(t, v);
    const usual = split && travelerId ? pathFor(split, travelerId) : path;
    const overlappingVisits = visibleVisits.filter((o) => {
      const otherPath = visitPaths.get(o.id);
      return (
        o.id !== v.id &&
        ((!path && !individual.has(v.id)) ||
          (!otherPath && !individual.has(o.id)) ||
          attendeeIds.some((id) => attendance.get(o.id)!.includes(id)) ||
          (!attendeeIds.length && path && path.id === otherPath?.id)) &&
        visitsOverlap(o, v)
      );
    });
    const overlappingBlocks = t.blocks.filter((b) => b.id !== v.regionBlockId && overlaps(b.time, v.time));
    const conflictIds = [...overlappingVisits, ...overlappingBlocks].map((entry) => entry.id);
    const saved = base(aid);
    const transport = p.kind === "activity" && saved.category === "transport";
    const agendaZone = transport ? v.time.start.zone : zoneOf(v, attendeeIds);
    const own = { start: { ...v.time.start, zone: agendaZone }, end: { ...v.time.end, zone: agendaZone } };
    const time = !transport && fixed.has(v) && agendaZone !== v.time.start.zone ? own : v.time;
    const shownTicket = (b: TimedVisit["bookings"][number]) =>
      b.ticketTime && !transport && !bookingZoneKept(v, b) ? onClock(b.ticketTime, agendaZone) : b.ticketTime;
    const [booking] = v.bookings;
    return {
      ...saved,
      id: v.id,
      pathId: path?.id,
      attendeeIds,
      unusualAttendance: transport
        ? individual.has(v.id)
        : Boolean(separate && (!usual || !samePeople(attendeeIds, usual.travelerIds))),
      crossing: Boolean(separate && !fitsSplit(split.time, v.time)),
      kind: "visit",
      ...clockFields(time),
      agendaZone,
      ticketTime: v.flightTime ?? (booking && (shownTicket(booking) ?? time)),
      ticketZoneChosen: booking && bookingZoneKept(v, booking),
      departure: transport
        ? { ...v.time.start, zone: v.time.start.localZone ?? v.flightTime?.start.zone ?? v.time.start.zone }
        : undefined,
      arrival: transport ? v.time.end : undefined,
      landing: v.route && saved.subcategory === "Flight" ? v.time.end : undefined,
      route: v.route,
      notes: v.notes || "",
      booked: !!v.bookings.length,
      mismatchedBookings: v.bookings.flatMap((b) => {
        const ticketTime = b.ticketTime ?? v.flightTime;
        return ticketTime && differentTicketTime(ticketTime, v.time)
          ? [{ ...b, ticketTime: shownTicket(b) ?? ticketTime }]
          : [];
      }),
      bookingReference: v.bookings[0]?.reference,
      bookedActivityId: v.bookings[0]?.activityId,
      blockId: v.regionBlockId,
      conflict: conflictIds.length > 0,
      conflictIds,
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
    ...regionItems,
    ...dayIdeas,
    ...visits,
    ...staysFor(t, travelerId).map((s): StayItem => ({
      ...base(s.activityId),
      id: s.id,
      kind: "stay",
      comparing: !!s.comparing,
      date: s.checkIn,
      endDate: s.checkOut,
      notes: s.notes || "",
      ...(s.comparing ? { title: stayStatus(s), location: "", url: "", region: "" } : {}),
      attendeeIds: s.travelerIds,
      bookingReference: s.comparing
        ? undefined
        : s.bookings.find((b) => b.activityId === s.activityId)?.reference,
      booked: stayStatus(s) === "Booked",
      reservedStay: s.comparing ? undefined : differentStayDates(s),
    })),
  ];
}

export function isTimed(item: AgendaItem): item is TimedItem {
  return item.kind === "visit" || item.kind === "block";
}

/** A visit, or anything for a day or an outing that has no time yet. */
export function isPlacedActivity(item: AgendaItem): item is PlacedActivity {
  return item.kind === "visit" || item.kind === "idea";
}

export function itemTitle(item: Item): string {
  if (item.kind !== "visit") return item.title;
  const primary = item.options?.find((option) => option.id === item.primaryOptionId);
  return primary?.title.trim() || item.title;
}
