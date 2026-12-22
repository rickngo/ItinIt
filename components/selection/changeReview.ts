import {
  addDays,
  agendaItems,
  endpointLabel,
  formatDate,
  formatTime,
  type AgendaItem,
  timeMinutes,
  transportLeg,
  travelerNames,
  type Trip,
} from "@/lib/model";
import { coverage, dateRange } from "@/lib/accommodation";
import { commitmentName } from "@/lib/editQuestions";
import { changedRecords } from "@/lib/planning";

function when(item: AgendaItem) {
  if (item.kind === "visit" && item.departure && item.arrival)
    return endpointLabel(item.departure) + " – " + endpointLabel(item.arrival);
  const day = formatDate(item.date);
  if (item.kind === "stay") return day + " – " + formatDate(item.endDate);
  if (item.kind === "idea") return day + (item.blockId ? " · Possible stop" : " · Anytime");
  const date = (time: string) => addDays(item.date, Math.floor(timeMinutes(time) / 1440));
  const endDay = date(item.endTime) === date(item.time) ? "" : formatDate(date(item.endTime)) + " · ";
  return (
    formatDate(date(item.time)) + " · " + formatTime(item.time) + " – " + endDay + formatTime(item.endTime)
  );
}
/** Who an entry is for. An idea or an outing is for everyone. */
const people = (item: AgendaItem) =>
  item.kind === "visit" || item.kind === "stay" ? (item.attendeeIds ?? []) : [];
const pathOf = (item: AgendaItem) => (item.kind === "visit" ? item.pathId : undefined);

// Build both the group confirmation and personal recovery warnings from the
// actual proposed trip, including other travelers' paths and backup bookings.
export function changeReview(base: Trip, next: Trip, labels?: Map<string, string>) {
  const before = new Map(agendaItems(base).map((i) => [i.id, i]));
  const after = new Map(agendaItems(next).map((i) => [i.id, i]));
  const changed = new Set([
    ...changedRecords(base.visits, next.visits),
    ...changedRecords(base.blocks, next.blocks),
    ...changedRecords(base.dayIdeas, next.dayIdeas),
    ...changedRecords(base.stays, next.stays),
  ]);
  const periods = changedRecords(base.splits, next.splits);
  for (const [id, item] of before) {
    const other = after.get(id);
    if (
      other &&
      (item.date !== other.date ||
        pathOf(item) !== pathOf(other) ||
        people(item).join() !== people(other).join())
    )
      changed.add(id);
  }
  const rows: string[] = [];
  const bookings: string[] = [];
  const overlaps: string[] = [];
  const nights: string[] = [];
  const connections: string[] = [];
  const pairs = new Set<string>();
  for (const id of periods) {
    const range = (t: Trip) => {
      const split = t.splits.find((s) => s.id === id);
      return split && endpointLabel(split.time.start) + " – " + endpointLabel(split.time.end);
    };
    const start = range(base),
      end = range(next);
    if (start !== end)
      rows.push("Separate plans · " + [start, end ?? "End separate plans"].filter(Boolean).join(" → "));
  }
  for (const id of changed) {
    const old = before.get(id);
    const planned = after.get(id);
    const item = planned ?? old!;
    const guests = people(item).length
      ? travelerNames(planned ? next : base, people(item), undefined, labels)
      : "";
    const from = old && when(old);
    const to = planned ? when(planned) : "Remove";
    const detail = from && from !== to ? from + " → " + to : to;
    // Without this, a change to the notes alone would look like no change at all.
    const notes = old && planned && old.notes !== planned.notes && "Notes: " + (planned.notes || "none");
    rows.push([commitmentName(item), detail, guests, notes].filter(Boolean).join(" · "));
    if (planned && "conflictIds" in planned) {
      for (const other of planned.conflictIds) {
        const key = JSON.stringify([other, id].sort());
        if (pairs.has(key)) continue;
        pairs.add(key);
        const conflict = after.get(other)!;
        overlaps.push(
          commitmentName(item) + " overlaps " + commitmentName(conflict) + " · " + when(conflict),
        );
      }
    }
    const visit = base.visits.find((v) => v.id === id);
    const stay = base.stays.find((s) => s.id === id);
    const target = next.visits.find((v) => v.id === id) ?? next.stays.find((s) => s.id === id);
    for (const booking of visit?.bookings ?? stay?.bookings ?? []) {
      const ticket = booking.ticketTime ?? visit?.flightTime ?? visit?.time;
      const original = ticket
        ? endpointLabel(ticket.start) + " – " + endpointLabel(ticket.end)
        : dateRange(stay!.bookings.find((b) => b.activityId === booking.activityId)?.reserved ?? stay!);
      const title =
        old?.kind === "visit" && old.route
          ? commitmentName(old)
          : base.activities.find((a) => a.id === booking.activityId)?.name;
      const kept = target?.bookings.some(
        (b) => b.activityId === booking.activityId && b.reference === booking.reference,
      );
      bookings.push(
        [
          title,
          booking.reference,
          "Reserved for " + original,
          !kept && "Remove confirmation from this plan",
          planned && "New plan · " + when(planned),
        ]
          .filter(Boolean)
          .join(" · "),
      );
    }
  }
  for (const id of changedRecords(base.journeys, next.journeys)) {
    const old = base.journeys.find((j) => j.id === id);
    for (const leg of old?.legs ?? []) {
      if (!leg.pending?.booking) continue;
      const current = next.journeys.find((j) => j.id === id)?.legs.find((l) => l.id === leg.id);
      if (JSON.stringify(leg) !== JSON.stringify(current))
        bookings.push(
          [transportLeg(base, leg).label, leg.pending.booking.reference, formatDate(leg.pending.date)]
            .filter(Boolean)
            .join(" · "),
        );
    }
  }
  for (const j of next.journeys) {
    if (
      !j.legs.some((l) => changed.has(l.id)) &&
      !base.journeys.find((b) => b.id === j.id)?.legs.some((l) => changed.has(l.id))
    )
      continue;
    for (let i = 1; i < j.legs.length; i++) {
      const a = transportLeg(next, j.legs[i - 1]!),
        b = transportLeg(next, j.legs[i]!);
      if (a.arrival && b.departure)
        connections.push(
          a.label +
            " to " +
            b.label +
            " · " +
            Math.round((Date.parse(b.departure.instant) - Date.parse(a.arrival.instant)) / 60000) +
            " min between legs",
        );
    }
  }
  if (
    [...changed].some((id) =>
      [before.get(id), after.get(id)].some((i) => i?.kind === "stay" || i?.category === "transport"),
    )
  ) {
    for (const person of next.travelers.length ? next.travelers : [undefined]) {
      const who = person && (labels?.get(person.id) ?? person.name);
      const current = new Map(coverage(base, person?.id).map((n) => [n.day, n.status]));
      for (const { day, status } of coverage(next, person?.id)) {
        if (status !== current.get(day))
          nights.push(
            [who, formatDate(day), [current.get(day), status].filter(Boolean).join(" → ")]
              .filter(Boolean)
              .join(" · "),
          );
        current.delete(day);
      }
      for (const [day, status] of current)
        nights.push([who, formatDate(day), status + " → No longer covered"].filter(Boolean).join(" · "));
    }
  }
  return { rows, bookings, overlaps, nights, connections };
}
