import {
  differentTicketTime,
  elapsedTime,
  formatDate,
  formatTime,
  instantAt,
  type Journey,
  localEndpoint,
  transportLeg,
  type Trip,
} from "@/lib/model";
import { zoneName } from "@/lib/timeZones";

export type JourneyRow = ReturnType<typeof journeyRow>;
export type Leg = ReturnType<typeof transportLeg>;

export function journeyRow(trip: Trip, journey: Journey) {
  const legs = journey.legs.map((l) => transportLeg(trip, l));
  const first = legs[0]!,
    last = legs.at(-1)!;
  const title = first.route.from + " → " + last.route.to;
  const modes = [...new Set(legs.map((l) => l.mode.name))].join(" + ");
  const bookings = legs.filter((l) => l.booking).length;
  const warning = bookingWarning(legs);
  // A personal view can skip a middle leg. Never turn that absence into a layover.
  const original = trip.journeys.find((j) => j.id === journey.id)?.legs ?? journey.legs;
  const adjacent = legs
    .slice(1)
    .map((leg, i) => original[original.findIndex((l) => l.id === leg.id) - 1]?.id === legs[i]!.id);
  const status =
    bookings === legs.length ? "Booked" : bookings ? bookings + " of " + legs.length + " booked" : "Planned";
  const timed = legs.every((l) => l.departure);
  const start = first.departure && localEndpoint(first.departure);
  const end = last.arrival && localEndpoint(last.arrival);
  const different = start && end && start.zone !== end.zone;
  const dates = [
    formatDate(first.date),
    start && formatTime(start.time) + (different ? " · " + zoneName(start.zone) : ""),
    end &&
      (end.date !== first.date ? formatDate(end.date) + " · " : "") +
        formatTime(end.time) +
        (different ? " · " + zoneName(end.zone) : ""),
  ];
  const elapsed = timed && adjacent.every(Boolean) ? elapsedTime(first.departure!, last.arrival!) : undefined;
  const remaining = timed ? "Separate parts" : legs.every((l) => l.pending) ? "Anytime" : "Times pending";
  const schedule = [
    start && end
      ? dates[0] + " · " + dates[1] + " → " + dates[2]
      : [dates[0], start && "Depart " + dates[1], end && "Arrive " + dates[2]].filter(Boolean).join(" · "),
    elapsed ?? remaining,
    legs.length > 1 && legs.length + " parts",
  ]
    .filter(Boolean)
    .join(" · ");
  const when = [
    formatDate(first.date),
    start && (timed && end ? formatTime(start.time) + " → " + formatTime(end.time) : formatTime(start.time)),
    !timed && remaining,
    status !== "Planned" && status,
  ]
    .filter(Boolean)
    .join(" · ");
  const search = legs
    .map((l) =>
      [
        l.label,
        l.route.from,
        l.route.to,
        l.mode.name,
        l.mode.subcategory,
        l.service,
        l.booking?.reference,
      ].join(" "),
    )
    .join(" ");
  const order = first.departure?.instant ?? instantAt(first.date, "23:59", first.pending!.departureZone);
  return {
    journey,
    first,
    adjacent,
    elapsed,
    remaining,
    title,
    modes,
    schedule,
    when,
    status,
    warning,
    search,
    timed,
    legs,
    order: Date.parse(order),
  };
}

export function journeyZones(rows: JourneyRow[]) {
  return new Set(
    rows.flatMap(({ legs }) =>
      legs.flatMap((l) => [
        l.departure?.zone ?? l.pending?.departureZone,
        l.arrival?.zone ?? l.pending?.arrivalZone,
      ]),
    ),
  );
}

function ticketChanged(leg: Leg) {
  return !!(
    leg.booking &&
    leg.ticket &&
    (!leg.departure ||
      !leg.arrival ||
      differentTicketTime(leg.ticket, { start: leg.departure, end: leg.arrival }))
  );
}

function routeChanged(leg: Leg) {
  return (
    leg.booking &&
    leg.reservedRoute &&
    (leg.reservedRoute.from !== leg.route.from || leg.reservedRoute.to !== leg.route.to)
  );
}

export function bookingWarning(legs: Leg[]) {
  const time = legs.some(ticketChanged);
  const route = legs.some(routeChanged);
  if (time && route) return "Check booking times and route";
  return time ? "Check booking times" : route ? "Check booked route" : "";
}
