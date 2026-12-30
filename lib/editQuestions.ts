import { dateRange, sameDates } from "./stays";
import {
  addDays,
  agendaItems,
  clockFields,
  formatDate,
  formatTime,
  hoursLabel,
  ideaPeople,
  isTimed,
  periodLabel,
  samePeople,
  type SeparatePlans,
  timeMinutes,
  transportLeg,
  travelerNames,
  type AgendaItem,
  type VisitItem,
  type TimedPlan,
  timedPlans,
  type TimeRange,
  type Trip,
  visitPath,
} from "./model";
import { visitsInSeparatePlans } from "./planning";

export type BookingChange = { name: string; reservation: TimeRange; plan: VisitItem };

export type EditQuestion =
  | { kind: "stay"; name: string; current: string; proposed: string; reservations: string[] }
  | { kind: "attendance"; bookings: string[] }
  | { kind: "bookings"; changes: BookingChange[] }
  | { kind: "parent"; count: number; booked: number; changes: BookingChange[] }
  | { kind: "separatePlans"; count: number }
  | { kind: "share"; name: string; booked: boolean }
  | { kind: "overlap"; visit: VisitItem; commitments: VisitItem[] };

type Context = {
  labels?: Map<string, string>;
  selfId?: string;
};

type Edit = Context & {
  base: Trip;
  next: Trip;
  before: AgendaItem[];
  planned: AgendaItem[];
  movedVisits: TimedPlan[];
  regrouped: VisitItem[];
  shared: AgendaItem[];
};

export const commitmentName = (item: AgendaItem) =>
  item.kind === "visit" && item.route ? item.route.from + " → " + item.route.to : item.title;

export function visitTime(item: VisitItem) {
  if (item.departure && item.arrival) return periodLabel({ start: item.departure, end: item.arrival }, true);
  const startDay = addDays(item.date, Math.floor(timeMinutes(item.time) / 1440));
  const endDay = addDays(item.date, Math.floor(timeMinutes(item.endTime) / 1440));
  if (startDay === endDay) return `${formatDate(startDay)} · ${hoursLabel(item.time, item.endTime)}`;
  return [
    `${formatDate(startDay)} · ${formatTime(item.time)}`,
    `${formatDate(endDay)} · ${formatTime(item.endTime)}`,
  ].join(" – ");
}

const byId = <T extends { id: string }>(rows: T[], id: string) => rows.find((row) => row.id === id);

const visitsIn = (items: AgendaItem[]) => items.filter((item) => item.kind === "visit");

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
  const before = agendaItems(base);
  const planned = agendaItems(next);
  const movedVisits = retimed(timedPlans(base), timedPlans(next));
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
    shared: planned.filter((item) => {
      const idea = byId(base.dayIdeas, item.id);
      if (idea)
        return (
          !!ideaPeople(idea) &&
          (item.kind === "visit" ? !item.pathId : item.kind === "idea" && !!item.parentId)
        );
      const old = byId(base.visits, item.id);
      const path = old && visitPath(base, old);
      return (
        path &&
        next.separatePlans.some((separatePlans) => byId(separatePlans.paths, path.id)) &&
        !byId(next.visits, item.id)?.pathId &&
        (item.kind === "idea" ? !item.attendeeIds : byId(movedVisits, item.id))
      );
    }),
  };
  const parent = base.visits.find((visit) => {
    const after = byId(next.visits, visit.id);
    return (
      visit.holds &&
      after?.holds &&
      after.time.start.instant !== visit.time.start.instant &&
      movedVisits.some((v) => v.parentId === visit.id)
    );
  });
  const separatePlans = base.separatePlans.find((row) => {
    const after = byId(next.separatePlans, row.id);
    return after && after.time.start.instant !== row.time.start.instant && carried(edit, row).length;
  });
  const changes = bookingChanges(edit);
  return [
    ...edit.shared.map((item) => ({
      kind: "share" as const,
      name: commitmentName(item),
      booked: item.kind === "visit" && item.booked,
    })),
    ...stayQuestions(edit),
    ...attendanceQuestions(edit),
    ...(parent ? [parentQuestion(edit, parent.id, changes)] : []),
    ...(separatePlans && !changes.length ? [separatePlansQuestion(edit, separatePlans)] : []),
    ...(!parent && changes.length ? [{ kind: "bookings", changes } as const] : []),
    ...overlapQuestions(edit, parent?.id),
  ];
}

function bookingChanges({ base, planned, movedVisits }: Edit): BookingChange[] {
  return movedVisits.flatMap((visit) => {
    const original = byId(timedPlans(base), visit.id);
    if (!original) return [];
    const plan = byId(visitsIn(planned), visit.id)!;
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
    const after = byId(next.stays, stay.id);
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

function attendanceQuestions({ base, next, regrouped, shared, labels, selfId }: Edit): EditQuestion[] {
  const bookings = regrouped
    .filter((item) => item.booked && !byId(shared, item.id))
    .map((item) => item.title + " · " + travelerNames(next, item.attendeeIds, selfId, labels));
  if (base.travelers.length && next.travelers.length > base.travelers.length) {
    for (const stay of next.stays.filter((s) => !s.travelerIds))
      for (const b of stay.bookings)
        bookings.push(byId(next.activities, b.activityId)!.name + " · " + formatDate(stay.checkIn));
    for (const leg of next.transport.flatMap((j) => j.legs))
      if (leg.pending && leg.booking && !leg.travelerIds)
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

const carried = ({ base, movedVisits }: Edit, separatePlans: SeparatePlans) =>
  visitsInSeparatePlans(base, separatePlans).filter((visit) => byId(movedVisits, visit.id));

const separatePlansQuestion = (edit: Edit, separatePlans: SeparatePlans): EditQuestion => ({
  kind: "separatePlans",
  count: carried(edit, separatePlans).length,
});

function overlapQuestions(edit: Edit, parentId?: string): EditQuestion[] {
  const { before, planned, movedVisits, regrouped } = edit;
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
