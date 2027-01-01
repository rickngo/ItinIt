import { sameDates } from "@/lib/stays";
import { type TravelerId, formatDate, leadPlaceToStay, sameName, transportLeg, type Trip } from "@/lib/model";
import { wrongDates } from "../../stays/checkDates";
import { inspectLegs, type LegCheck, type LegField } from "../../transport/inspectLegs";
import { airportCode } from "../../transport/transportDraft";
import type { Found, FoundStay, FoundTransport } from "./found";
import { firstOf, sure, lastOf } from "@/lib/sure";

export type Problem = { short: string; error: string; field?: string };

const otherBooking = (a = "", b = "") => !!a && !!b && a !== b;

export function inTrip(trip: Trip, found: Found) {
  if (found.kind === "stay") {
    const { name, reference } = found.stay;
    return trip.stays.some((stay) => {
      const placeToStay = trip.activities.find((a) => a.id === leadPlaceToStay(stay));
      const booking = stay.bookings.find((b) => b.activityId === placeToStay?.id);
      return (
        !!placeToStay &&
        sameName(placeToStay.name, name) &&
        sameDates(stay, found.stay) &&
        !otherBooking(booking?.reference, reference)
      );
    });
  }
  const { leg } = found;
  const time = firstOf(inspectLegs(trip, [leg])).time;
  return trip.transport.some((transport) =>
    transport.legs.some((link) => {
      const { route, date, departure } = transportLeg(trip, link);
      return (
        sameName(route.from, leg.from) &&
        sameName(route.to, leg.to) &&
        date === leg.start.date &&
        (!departure || !time || departure.instant === time.start.instant)
      );
    }),
  );
}

/** Legs that connect are saved together, unless the leg before was left out. */
export function transportIn(found: Found[]) {
  const transport: FoundTransport[][] = [];
  let before: FoundTransport | undefined;
  for (const each of found) {
    if (each.kind === "stay") continue;
    if (each.connects && before && before.picked === each.picked) lastOf(transport).push(each);
    else transport.push([each]);
    before = each;
  }
  return transport;
}

export function checkLegs(trip: Trip, found: Found[], person: TravelerId) {
  const checks = new Map<string, LegCheck>();
  for (const transport of transportIn(found)) {
    const legs = transport.map((ride) => ride.leg);
    for (const check of inspectLegs(trip, legs, person)) checks.set(sure(legs[check.index]).id, check);
  }
  return checks;
}

export const zoneUnsure = ({ leg, modeKnown }: FoundTransport) =>
  modeKnown && leg.mode.type !== "Flight" && !(leg.startChosen && leg.endChosen);

const blankFields: [LegField, string][] = [
  ["from", "departure place"],
  ["to", "arrival place"],
  ["date", "departure date"],
  ["arrivalDate", "arrival date"],
  ["time", "departure time"],
  ["arrivalTime", "arrival time"],
];

function blankField({ leg }: FoundTransport) {
  const half = !!leg.start.time !== !!leg.end.time;
  const values: Partial<Record<LegField, string>> = {
    from: leg.from.trim(),
    to: leg.to.trim(),
    date: leg.start.date,
    arrivalDate: leg.end.date,
    time: leg.start.time || (half ? "" : "none"),
    arrivalTime: leg.end.time || (half ? "" : "none"),
  };
  return blankFields.find(([field]) => !values[field]);
}

export function legProblem(found: FoundTransport, check: LegCheck): Problem | undefined {
  const { leg, modeKnown } = found;
  if (!modeKnown) return { short: "No kind of transport", error: "Choose the kind of transport." };
  const blank = blankField(found);
  if (blank) {
    const [field, words] = blank;
    return { short: "No " + words, error: `Enter the ${words}.`, field };
  }
  const place = !airportCode(leg.from) ? "from" : !airportCode(leg.to) ? "to" : undefined;
  if (leg.mode.type === "Flight" && place)
    return { short: "No airport code", error: "Enter a three-letter airport code.", field: place };
  return check.error ? { short: check.error, error: check.error, field: check.field } : undefined;
}

export function stayProblem(trip: Trip, { stay }: FoundStay): Problem | undefined {
  if (!stay.name.trim()) return { short: "No name", error: "Enter a name.", field: "name" };
  if (!stay.checkIn)
    return { short: "No check-in date", error: "Enter the check-in date.", field: "checkIn" };
  if (!stay.checkOut)
    return { short: "No checkout date", error: "Enter the checkout date.", field: "checkOut" };
  const wrong = wrongDates(trip, stay);
  if (!wrong) return;
  const outside = stay.checkIn < stay.checkOut;
  const short = outside
    ? `Outside your trip, ${formatDate(trip.startDate)} – ${formatDate(trip.endDate)}`
    : wrong.problem;
  return { short, error: wrong.problem, field: wrong.field };
}
