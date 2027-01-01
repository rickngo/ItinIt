import { dateRange, sameDates } from "./stays";
import {
  type TravelerId,
  type VisitId,
  addDays,
  agendaItems,
  byId,
  clockFields,
  formatDate,
  formatTime,
  hoursLabel,
  ideaPeople,
  isTimed,
  periodLabel,
  routeLabel,
  samePeople,
  type SeparatePlans,
  timeMinutes,
  transportLeg,
  travelerNames,
  type AgendaItem,
  type TimedItem,
  type TimedPlan,
  timedPlans,
  type TimeRange,
  type Trip,
  visitPath,
} from "./model";
import { visitsInSeparatePlans } from "./planning";
import { sure } from "./sure";

export type BookingChange = { name: string; reservation: TimeRange; plan: TimedItem };

export type EditQuestion =
  | { kind: "stay"; name: string; current: string; proposed: string; reservations: string[] }
  | { kind: "attendance"; bookings: string[] }
  | { kind: "bookings"; changes: BookingChange[] }
  | { kind: "parent"; count: number; booked: number; changes: BookingChange[] }
  | { kind: "separatePlans"; count: number }
  | { kind: "share"; name: string; booked: boolean }
  | { kind: "overlap"; visit: TimedItem; commitments: TimedItem[] };

type Context = {
  labels?: Map<string, string>;
  selfId?: TravelerId;
};

type Edit = Context & {
  base: Trip;
  next: Trip;
  before: Map<string, AgendaItem>;
  planned: Map<string, AgendaItem>;
  /** In the order of the itinerary. */
  timed: TimedItem[];
  moved: Map<string, TimedPlan>;
  regrouped: TimedItem[];
  shared: AgendaItem[];
};

export const commitmentName = (item: AgendaItem) =>
  item.kind === "leg" ? routeLabel(item.route) : item.title;

export function visitTime(item: TimedItem) {
  if (item.kind === "leg") return periodLabel({ start: item.departure, end: item.arrival }, true);
  const startDay = addDays(item.date, Math.floor(timeMinutes(item.time) / 1440));
  const endDay = addDays(item.date, Math.floor(timeMinutes(item.endTime) / 1440));
  if (startDay === endDay) return `${formatDate(startDay)} · ${hoursLabel(item.time, item.endTime)}`;
  return [
    `${formatDate(startDay)} · ${formatTime(item.time)}`,
    `${formatDate(endDay)} · ${formatTime(item.endTime)}`,
  ].join(" – ");
}

function retimed(before: TimedPlan[], after: TimedPlan[]) {
  const old = new Map(before.map((row) => [row.id, row.time]));
  return after.filter(({ id, time, route }) => {
    const was = old.get(id);
    if (!was) return true;
    const sameMoment = was.start.instant === time.start.instant && was.end.instant === time.end.instant;
    const hours = (range: TimeRange) => JSON.stringify(clockFields(range));
    return !sameMoment && (!!route || hours(was) !== hours(time));
  });
}

export function editQuestions(base: Trip, next: Trip, context: Context = {}): EditQuestion[] {
  const before = byId(agendaItems(base));
  const planned = byId(agendaItems(next));
  const timed = [...planned.values()].filter(isTimed);
  const moved = byId(retimed(timedPlans(base), timedPlans(next)));
  const ideas = byId(base.dayIdeas);
  const visits = { before: byId(base.visits), after: byId(next.visits) };
  const edit: Edit = {
    ...context,
    base,
    next,
    before,
    planned,
    timed,
    moved,
    regrouped: timed.filter((item) => {
      const old = before.get(item.id);
      if (!old || !isTimed(old)) return false;
      const attended = base.travelers.length ? old.attendeeIds : next.travelers.map((p) => p.id);
      return !samePeople(attended, item.attendeeIds);
    }),
    shared: [...planned.values()].filter((item) => {
      const idea = ideas.get(item.id);
      if (idea)
        return (
          !!ideaPeople(idea) &&
          (item.kind === "visit" ? !item.pathId : item.kind === "idea" && !!item.parentId)
        );
      const old = visits.before.get(item.id);
      const path = old && visitPath(base, old);
      return (
        path &&
        next.separatePlans.some(({ paths }) => paths.some((row) => row.id === path.id)) &&
        !visits.after.get(item.id)?.pathId &&
        (item.kind === "idea" ? !item.attendeeIds : moved.has(item.id))
      );
    }),
  };
  const parent = base.visits.find((visit) => {
    const after = visits.after.get(visit.id);
    return (
      visit.holds &&
      after?.holds &&
      after.time.start.instant !== visit.time.start.instant &&
      [...moved.values()].some((v) => v.parentId === visit.id)
    );
  });
  const separatePlans = base.separatePlans.find((row) => {
    const after = next.separatePlans.find(({ id }) => id === row.id);
    return after && after.time.start.instant !== row.time.start.instant && carried(edit, row).length;
  });
  const changes = bookingChanges(edit);
  return [
    ...edit.shared.map((item) => ({
      kind: "share" as const,
      name: commitmentName(item),
      booked: isTimed(item) && item.booked,
    })),
    ...stayQuestions(edit),
    ...attendanceQuestions(edit),
    ...(parent ? [parentQuestion(edit, parent.id, changes)] : []),
    ...(separatePlans && !changes.length ? [separatePlansQuestion(edit, separatePlans)] : []),
    ...(!parent && changes.length ? [{ kind: "bookings", changes } as const] : []),
    ...overlapQuestions(edit, parent?.id),
  ];
}

function bookingChanges({ base, planned, moved }: Edit): BookingChange[] {
  const originals = byId(timedPlans(base));
  return [...moved.values()].flatMap((visit) => {
    const original = originals.get(visit.id);
    const plan = planned.get(visit.id);
    if (!original || !plan || !isTimed(plan)) return [];
    return original.bookings.map((booking) => ({
      name: visit.route
        ? commitmentName(plan)
        : (base.activities.find((a) => a.id === booking.activityId)?.name ?? plan.title),
      reservation: booking.ticketTime ?? original.time,
      plan,
    }));
  });
}

function stayQuestions({ base, next, before, planned, labels }: Edit): EditQuestion[] {
  return base.stays.flatMap((stay) => {
    const after = next.stays.find(({ id }) => id === stay.id);
    if (!stay.bookings.length || !after) return [];
    const reservationKept = stay.bookings.every((b) =>
      after.bookings.some((a) => a.activityId === b.activityId && a.reference === b.reference),
    );
    if (
      reservationKept &&
      sameDates(stay, after) &&
      stay.primaryActivityId === after.primaryActivityId &&
      samePeople(stay.travelerIds ?? [], after.travelerIds ?? [])
    )
      return [];
    const guests = after.travelerIds ? travelerNames(next, after.travelerIds, undefined, labels) : "Everyone";
    return {
      kind: "stay",
      name: sure(before.get(stay.id)).title,
      current: dateRange(stay),
      proposed: [
        sure(planned.get(stay.id)).title,
        dateRange(after),
        ...(next.travelers.length ? [guests] : []),
      ].join(" · "),
      reservations: stay.bookings.map((b) =>
        [
          base.activities.find((a) => a.id === b.activityId)?.name,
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

function attendanceQuestions({ base, next, regrouped, shared, labels, selfId }: Edit): EditQuestion[] {
  const bookings = regrouped
    .filter((item) => item.booked && !shared.includes(item))
    .map((item) => item.title + " · " + travelerNames(next, item.attendeeIds, selfId, labels));
  if (base.travelers.length && next.travelers.length > base.travelers.length) {
    for (const stay of next.stays.filter((s) => !s.travelerIds))
      for (const b of stay.bookings)
        bookings.push(
          sure(next.activities.find((a) => a.id === b.activityId)).name + " · " + formatDate(stay.checkIn),
        );
    for (const leg of next.transport.flatMap((j) => j.legs))
      if (leg.pending && leg.booking && !leg.travelerIds)
        bookings.push(transportLeg(next, leg).label + " · " + formatDate(leg.pending.date));
  }
  return bookings.length ? [{ kind: "attendance", bookings }] : [];
}

function parentQuestion({ base }: Edit, parentId: VisitId, changes: BookingChange[]): EditQuestion {
  return {
    kind: "parent",
    count: base.visits.filter((v) => v.parentId === parentId).length,
    booked: base.visits.filter((v) => (v.parentId === parentId || v.id === parentId) && v.bookings.length)
      .length,
    changes,
  };
}

const carried = ({ base, moved }: Edit, separatePlans: SeparatePlans) =>
  visitsInSeparatePlans(base, separatePlans).filter((visit) => moved.has(visit.id));

const separatePlansQuestion = (edit: Edit, separatePlans: SeparatePlans): EditQuestion => ({
  kind: "separatePlans",
  count: carried(edit, separatePlans).length,
});

function overlapQuestions(edit: Edit, parentId?: VisitId): EditQuestion[] {
  const { before, planned, timed, moved, regrouped } = edit;
  const conflictsBefore = (id: string) => {
    const old = before.get(id);
    return old && isTimed(old) ? old.conflictIds : [];
  };
  const newlyOverlapping = regrouped.filter(
    (item) => !moved.has(item.id) && item.conflictIds.some((id) => !conflictsBefore(item.id).includes(id)),
  );
  const askedForParent = new Set<string>();
  const askedPairs = new Set<string>();
  const questions: EditQuestion[] = [];
  for (const { id } of [...moved.values(), ...newlyOverlapping]) {
    const visit = planned.get(id);
    if (!visit || !isTimed(visit)) continue;
    const conflictIds = visit.conflictIds.filter((other) => {
      const pair = JSON.stringify([other, id].sort());
      if (askedPairs.has(pair) || (visit.kind === "visit" && visit.holds && askedForParent.has(other)))
        return false;
      askedPairs.add(pair);
      return true;
    });
    if (!conflictIds.length) continue;
    if (parentId && visit.kind === "visit" && visit.parentId === parentId)
      conflictIds.forEach((other) => askedForParent.add(other));
    questions.push({
      kind: "overlap",
      visit,
      commitments: timed
        .filter((item) => conflictIds.includes(item.id))
        .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`)),
    });
  }
  return questions;
}
