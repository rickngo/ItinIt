import { differentTicketTime, type LegId, periodLabel, transportLeg, type Trip } from "@/lib/model";
import type { LegCheck } from "./inspectLegs";
import type { LegDraft } from "./transportDraft";

const savedLeg = (trip: Trip, id: LegId) =>
  trip.transport.flatMap(({ legs }) => legs).find((leg) => leg.id === id);

export function isBooked(trip: Trip, id: LegId) {
  const leg = savedLeg(trip, id);
  return !!leg && !!transportLeg(trip, leg).booking;
}

export function bookingMismatch(trip: Trip, one: LegDraft, { time }: LegCheck) {
  const link = savedLeg(trip, one.id);
  if (!link || !one.booked) return "";
  const { ticket } = transportLeg(trip, link);
  const route = link.reservedRoute;
  return [
    ticket && (!time || differentTicketTime(ticket, time)) && "Booked for " + periodLabel(ticket, true),
    route &&
      (route.from !== one.from || route.to !== one.to) &&
      "Reserved route · " + route.from + " → " + route.to,
  ]
    .filter(Boolean)
    .join("\n");
}
