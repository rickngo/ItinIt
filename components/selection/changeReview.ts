import {
  type ItemId,
  type SelectedId,
  type ActivityId,
  byId,
  agendaItems,
  isTimed,
  periodLabel,
  formatDate,
  type AgendaItem,
  transportLeg,
  timedPlans,
  travelerNames,
  type Trip,
} from "@/lib/model";
import { coverage, dateRange } from "@/lib/stays";
import { commitmentName, visitTime } from "@/lib/editQuestions";
import { changedRecords } from "@/lib/planning";
import { sure } from "@/lib/sure";

function when(item: AgendaItem) {
  if (isTimed(item)) return visitTime(item);
  const day = formatDate(item.date);
  if (item.kind === "stay") return day + " – " + formatDate(item.endDate);
  return day + (item.parentId ? " · Possible stop" : " · Anytime");
}
const people = (item: AgendaItem) => item.attendeeIds ?? [];
const pathOf = (item: AgendaItem) => (item.kind === "visit" ? item.pathId : undefined);

type TimedPlan = ReturnType<typeof timedPlans>[number];

type Review = {
  base: Trip;
  next: Trip;
  before: Map<string, AgendaItem>;
  after: Map<string, AgendaItem>;
  plansBefore: Map<string, TimedPlan>;
  plansAfter: Map<string, TimedPlan>;
  changed: Set<ItemId>;
  labels?: Map<string, string>;
};

function reviewOf(base: Trip, next: Trip, labels?: Map<string, string>): Review {
  const before = byId(agendaItems(base));
  const after = byId(agendaItems(next));
  const [plansBefore, plansAfter] = [timedPlans(base), timedPlans(next)];
  const changed = new Set<ItemId>([
    ...changedRecords(plansBefore, plansAfter),
    ...changedRecords(base.dayIdeas, next.dayIdeas),
    ...changedRecords(base.stays, next.stays),
  ]);
  for (const item of before.values()) {
    const { id } = item;
    const other = after.get(id);
    if (
      other &&
      (item.date !== other.date ||
        pathOf(item) !== pathOf(other) ||
        people(item).join() !== people(other).join())
    )
      changed.add(id);
  }
  return {
    base,
    next,
    before,
    after,
    plansBefore: byId(plansBefore),
    plansAfter: byId(plansAfter),
    changed,
    labels,
  };
}

function separatePlansRows({ base, next }: Review) {
  const period = (trip: Trip, id: SelectedId) => {
    const separatePlans = trip.separatePlans.find((s) => s.id === id);
    return separatePlans && periodLabel(separatePlans.time, true);
  };
  return [...changedRecords(base.separatePlans, next.separatePlans)].flatMap((id) => {
    const start = period(base, id);
    const end = period(next, id);
    return start === end
      ? []
      : ["Separate plans · " + [start, end ?? "End separate plans"].filter(Boolean).join(" → ")];
  });
}

function itemRow({ base, next, before, after, labels }: Review, id: SelectedId) {
  const old = before.get(id);
  const planned = after.get(id);
  const item = planned ?? sure(old);
  const guests = people(item).length
    ? travelerNames(planned ? next : base, people(item), undefined, labels)
    : "";
  const from = old && when(old);
  const to = planned ? when(planned) : "Remove";
  const detail = from && from !== to ? from + " → " + to : to;
  const notes = old && planned && old.notes !== planned.notes && "Notes: " + (planned.notes || "none");
  return [commitmentName(item), detail, guests, notes].filter(Boolean).join(" · ");
}

function overlapRows({ after, changed }: Review) {
  const pairs = new Map<string, string>();
  for (const id of changed) {
    const planned = after.get(id);
    if (!planned || !("conflictIds" in planned)) continue;
    for (const other of planned.conflictIds) {
      const key = JSON.stringify([other, id].sort());
      const conflict = sure(after.get(other));
      if (!pairs.has(key))
        pairs.set(
          key,
          commitmentName(planned) + " overlaps " + commitmentName(conflict) + " · " + when(conflict),
        );
    }
  }
  return [...pairs.values()];
}

function bookingRows({ base, next, before, after, plansBefore, plansAfter }: Review, id: SelectedId) {
  const old = before.get(id);
  const planned = after.get(id);
  const plan = plansBefore.get(id);
  const stay = base.stays.find((s) => s.id === id);
  const target = plansAfter.get(id) ?? next.stays.find((s) => s.id === id);
  const reserved = (activityId: ActivityId | undefined, ticket = plan?.time) =>
    ticket
      ? periodLabel(ticket, true)
      : dateRange(sure(stay).bookings.find((b) => b.activityId === activityId)?.reserved ?? sure(stay));
  return (plan?.bookings ?? stay?.bookings ?? []).map((booking) => {
    const { activityId, reference } = booking;
    const kept = target?.bookings.some((b) => b.activityId === activityId && b.reference === reference);
    return [
      old?.kind === "leg" ? commitmentName(old) : base.activities.find((a) => a.id === activityId)?.name,
      reference,
      "Reserved for " + reserved(activityId, "ticketTime" in booking ? booking.ticketTime : undefined),
      !kept && "Remove confirmation from this plan",
      planned && "New plan · " + when(planned),
    ]
      .filter(Boolean)
      .join(" · ");
  });
}

function untimedBookingRows({ base, next }: Review) {
  return [...changedRecords(base.transport, next.transport)].flatMap((id) => {
    const legsIn = (trip: Trip) => trip.transport.find((j) => j.id === id)?.legs ?? [];
    return legsIn(base).flatMap((leg) => {
      if (!leg.pending || !leg.booking) return [];
      const current = legsIn(next).find((l) => l.id === leg.id);
      if (JSON.stringify(leg) === JSON.stringify(current)) return [];
      return [transportLeg(base, leg).label, leg.booking.reference, formatDate(leg.pending.date)]
        .filter(Boolean)
        .join(" · ");
    });
  });
}

function connectionRows({ base, next, changed }: Review) {
  const rows: string[] = [];
  for (const transport of next.transport) {
    const legs = [...transport.legs, ...(base.transport.find((b) => b.id === transport.id)?.legs ?? [])];
    if (!legs.some((leg) => changed.has(leg.id))) continue;
    const rides = transport.legs.map((leg) => transportLeg(next, leg));
    rides.slice(1).forEach((to, i) => {
      const from = sure(rides[i]);
      if (!from.arrival || !to.departure) return;
      const wait = Date.parse(to.departure.instant) - Date.parse(from.arrival.instant);
      rows.push(from.label + " to " + to.label + " · " + Math.round(wait / 60000) + " min between legs");
    });
  }
  return rows;
}

function nightRows({ base, next, before, after, changed, labels }: Review) {
  const touchesNights = [...changed].some((id) =>
    [before.get(id), after.get(id)].some((i) => i?.kind === "stay" || i?.category === "transport"),
  );
  if (!touchesNights) return [];
  const row = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(" · ");
  return (next.travelers.length ? next.travelers : [undefined]).flatMap((person) => {
    const who = person && (labels?.get(person.id) ?? person.name);
    const left = new Map(coverage(base, person?.id).map((n) => [n.day, n.status]));
    const rows: string[] = [];
    for (const { day, status } of coverage(next, person?.id)) {
      const old = left.get(day);
      if (status !== old) rows.push(row(who, formatDate(day), [old, status].filter(Boolean).join(" → ")));
      left.delete(day);
    }
    for (const [day, status] of left) rows.push(row(who, formatDate(day), status + " → No longer covered"));
    return rows;
  });
}

export function changeReview(base: Trip, next: Trip, labels?: Map<string, string>) {
  const review = reviewOf(base, next, labels);
  const changed = [...review.changed];
  return {
    rows: [...separatePlansRows(review), ...changed.map((id) => itemRow(review, id))],
    bookings: [...changed.flatMap((id) => bookingRows(review, id)), ...untimedBookingRows(review)],
    overlaps: overlapRows(review),
    nights: nightRows(review),
    connections: connectionRows(review),
  };
}
