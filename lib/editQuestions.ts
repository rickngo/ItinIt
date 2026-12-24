import { dateRange, sameDates } from "./accommodation";
import {
  agendaItems,
  clockFields,
  formatDate,
  isTimed,
  samePeople,
  transportLeg,
  travelerNames,
  type AgendaItem,
  type VisitItem,
  type TimedVisit,
  type TimeRange,
  type Trip,
} from "./model";

/** A booked visit whose plan moves away from what was reserved. */
export type BookingChange = { name: string; reservation: TimeRange; plan: VisitItem };

/** Something an edit affects that the traveler confirms before it is saved. */
export type EditQuestion =
  | { kind: "stay"; name: string; current: string; proposed: string; reservations: string[] }
  | { kind: "attendance"; bookings: string[] }
  | { kind: "bookings"; changes: BookingChange[] }
  | { kind: "parent"; count: number; booked: number; changes: BookingChange[] }
  | { kind: "overlap"; visit: VisitItem; commitments: VisitItem[] };

type Context = {
  /** The names that the itinerary shows for its travelers. */
  labels?: Map<string, string>;
  /** The signed-in traveler, who is called "You". */
  selfId?: string;
  /** The transport form already showed what happens to its bookings. */
  reviewedJourney?: boolean;
};

type Timed = { id: string; time: TimeRange };

/** Both versions of a trip, with the entries that moved between them. */
type Edit = Context & {
  base: Trip;
  next: Trip;
  before: AgendaItem[];
  planned: AgendaItem[];
  movedVisits: TimedVisit[];
  /** Visits that kept their place in the trip but gained or lost a traveler. */
  regrouped: VisitItem[];
};

export const commitmentName = (item: AgendaItem) =>
  item.kind === "visit" && item.route ? item.route.from + " → " + item.route.to : item.title;

const byId = <T extends { id: string }>(rows: T[], id: string) => rows.find((row) => row.id === id);

const visitsIn = (items: AgendaItem[]) => items.filter((item) => item.kind === "visit");

/**
 * New entries, and those whose start or end changed. A plan at the same hours after transport
 * changed the time zone is where it was, unlike transport itself.
 */
function retimed<T extends Timed>(before: T[], after: T[]) {
  const old = new Map(before.map((row) => [row.id, row.time]));
  return after.filter(({ id, time }) => {
    const was = old.get(id);
    if (!was) return true;
    const sameMoment = was.start.instant === time.start.instant && was.end.instant === time.end.instant;
    const hours = (range: TimeRange) => JSON.stringify(clockFields(range));
    return !sameMoment && (!!time.start.localZone || hours(was) !== hours(time));
  });
}

/**
 * What the traveler should confirm before `next` replaces `base`, in the order to ask:
 * booked stays, attendance, booked visits, a moved parent activity, then overlaps.
 */
export function editQuestions(base: Trip, next: Trip, context: Context = {}): EditQuestion[] {
  const before = agendaItems(base);
  const planned = agendaItems(next);
  const movedVisits = retimed(base.visits, next.visits);
  const edit: Edit = {
    ...context,
    base,
    next,
    before,
    planned,
    movedVisits,
    regrouped: visitsIn(planned).filter((item) => {
      const old = byId(visitsIn(before), item.id);
      if (!old) return false;
      const attended = base.travelers.length ? old.attendeeIds : next.travelers.map((p) => p.id);
      return !samePeople(attended, item.attendeeIds);
    }),
  };
  // The visits inside move with it, unless only its start was dragged.
  const parent = base.visits.find((visit) => {
    const after = byId(next.visits, visit.id);
    return (
      visit.holds &&
      after?.holds &&
      after.time.start.instant !== visit.time.start.instant &&
      movedVisits.some((v) => v.parentId === visit.id)
    );
  });
  const changes = bookingChanges(edit);
  return [
    ...stayQuestions(edit),
    ...attendanceQuestions(edit),
    // Moving a parent activity asks about its bookings in the same question.
    ...(parent ? [parentQuestion(edit, parent.id, changes)] : []),
    ...(!parent && changes.length ? [{ kind: "bookings", changes } as const] : []),
    ...overlapQuestions(edit, parent?.id),
  ];
}

function bookingChanges({ base, planned, movedVisits, reviewedJourney }: Edit): BookingChange[] {
  return movedVisits.flatMap((visit) => {
    const original = byId(base.visits, visit.id);
    if (!original || (reviewedJourney && visit.route)) return [];
    const plan = byId(visitsIn(planned), visit.id)!;
    return original.bookings.map((booking) => ({
      name: visit.route
        ? commitmentName(plan)
        : (byId(base.activities, booking.activityId)?.name ?? plan.title),
      reservation: booking.ticketTime ?? original.flightTime ?? original.time,
      plan,
    }));
  });
}

function stayQuestions({ base, next, before, planned, labels }: Edit): EditQuestion[] {
  return base.stays.flatMap((stay) => {
    const after = byId(next.stays, stay.id);
    // Removal has its own confirmation with every reference.
    if (!stay.bookings.length || !after) return [];
    const reservationKept = stay.bookings.every((b) =>
      after.bookings.some((a) => a.activityId === b.activityId && a.reference === b.reference),
    );
    if (
      reservationKept &&
      sameDates(stay, after) &&
      stay.activityId === after.activityId &&
      !!stay.comparing === !!after.comparing &&
      samePeople(stay.travelerIds ?? [], after.travelerIds ?? [])
    )
      return [];
    const guests = after.travelerIds ? travelerNames(next, after.travelerIds, undefined, labels) : "Everyone";
    return {
      kind: "stay",
      name: byId(before, stay.id)!.title,
      current: dateRange(stay),
      proposed: [
        byId(planned, stay.id)!.title,
        dateRange(after),
        ...(next.travelers.length ? [guests] : []),
      ].join(" · "),
      reservations: stay.bookings.map((b) =>
        [
          byId(base.activities, b.activityId)?.name,
          b.reference,
          dateRange(b.reserved ?? stay),
          after.bookings.some((a) => a.activityId === b.activityId) ? "Reserved" : "Remove confirmation",
        ]
          .filter(Boolean)
          .join(" · "),
      ),
    };
  });
}

function attendanceQuestions({
  base,
  next,
  regrouped,
  labels,
  selfId,
  reviewedJourney,
}: Edit): EditQuestion[] {
  const bookings = regrouped
    .filter((item) => item.booked && !(reviewedJourney && item.route))
    .map((item) => item.title + " · " + travelerNames(next, item.attendeeIds, selfId, labels));
  // A new traveler joins every stay and journey that is planned for everyone.
  if (base.travelers.length && next.travelers.length > base.travelers.length) {
    for (const stay of next.stays.filter((s) => !s.travelerIds))
      for (const b of stay.bookings)
        bookings.push(byId(next.activities, b.activityId)!.name + " · " + formatDate(stay.checkIn));
    for (const leg of next.journeys.flatMap((j) => j.legs))
      if (leg.pending?.booking && !leg.travelerIds)
        bookings.push(transportLeg(next, leg).label + " · " + formatDate(leg.pending.date));
  }
  return bookings.length ? [{ kind: "attendance", bookings }] : [];
}

function parentQuestion({ base }: Edit, parentId: string, changes: BookingChange[]): EditQuestion {
  return {
    kind: "parent",
    count: base.visits.filter((v) => v.parentId === parentId).length,
    booked: base.visits.filter((v) => (v.parentId === parentId || v.id === parentId) && v.bookings.length)
      .length,
    changes,
  };
}

function overlapQuestions(edit: Edit, parentId?: string): EditQuestion[] {
  const { base, next, before, planned, movedVisits, regrouped } = edit;
  // A change of travelers can make a visit overlap without moving it.
  const newlyOverlapping = regrouped.filter(
    (item) =>
      !byId(movedVisits, item.id) &&
      item.conflictIds.some((id) => !byId(visitsIn(before), item.id)?.conflictIds.includes(id)),
  );
  const askedForParent = new Set<string>();
  const askedPairs = new Set<string>();
  const questions: EditQuestion[] = [];
  for (const { id } of [...movedVisits, ...newlyOverlapping]) {
    const visit = byId(planned.filter(isTimed), id);
    // A parent activity and the visits it carries can overlap the same commitment.
    // Ask about it once, and still ask about what only the parent overlaps.
    const conflictIds = (visit?.conflictIds ?? []).filter((other) => {
      const pair = JSON.stringify([other, id].sort());
      if (askedPairs.has(pair) || (visit?.holds && askedForParent.has(other))) return false;
      askedPairs.add(pair);
      return true;
    });
    if (!visit || !conflictIds.length) continue;
    if (parentId && visit.parentId === parentId) conflictIds.forEach((other) => askedForParent.add(other));
    questions.push({
      kind: "overlap",
      visit,
      commitments: planned
        .filter(isTimed)
        .filter((item) => conflictIds.includes(item.id))
        .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`)),
    });
  }
  return questions;
}
