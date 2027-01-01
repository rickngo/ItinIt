import type { PastedBooking, PastedTransport } from "@/lib/bookingFormat";
import {
  type TravelerId,
  isCalendarDate,
  newId,
  travelClock,
  type Trip,
  usualModes,
  zoneForClock,
} from "@/lib/model";
import { zoneFrom } from "../../transport/changeMode";
import { blankLeg, type LegDraft, train } from "../../transport/transportDraft";
import { findZones } from "../../transport/useAirportZones";
import { findCity } from "./cityZone";
import { inTrip } from "./foundChecks";
import type { Found, FoundStay, FoundTransport } from "./found";
import { sure } from "@/lib/sure";

type Values = PastedTransport["values"];

async function atCities(leg: LegDraft, values: Values): Promise<LegDraft> {
  const [from, to] = await Promise.all([
    findCity(values["from city"] ?? leg.from),
    findCity(values["to city"] ?? leg.to),
  ]);
  const left = from ? zoneFrom(leg, "from", from) : leg;
  return to ? zoneFrom(left, "to", to) : left;
}

async function foundTransport(values: Values, trip: Trip, person: TravelerId): Promise<FoundTransport> {
  const codes = [values["from airport code"], values["to airport code"]];
  const kind = values.kind ?? (codes[0] && codes[1] ? "Flight" : undefined);
  const flight = kind === "Flight";
  const mode = usualModes.find(({ type }) => type === kind);
  const day = values["departure date"] ?? "";
  const time = values["departure time"] ?? "";
  const ends = values["arrival time"] ?? "";
  const known = isCalendarDate(day) ? day : trip.startDate;
  const zone = flight ? "" : zoneForClock(travelClock(trip, person), known, time || "09:00");
  const [from, to] = (["from", "to"] as const).map(
    (end, i) => (flight && codes[i]) || values[end] || values[`${end} city`] || codes[i] || "",
  );
  const blank: LegDraft = {
    ...blankLeg(mode ?? train, day, zone, { from: sure(from), to: sure(to) }),
    startChosen: flight,
    endChosen: flight,
    booked: true,
    reference: values["confirmation number"] ?? "",
    service: values.number ?? "",
    seat: values.seat ?? "",
  };
  const leg: LegDraft = {
    ...blank,
    start: { ...blank.start, time },
    end: { ...blank.end, time: ends, date: values["arrival date"] ?? (ends ? "" : day) },
  };
  return {
    id: leg.id,
    kind: "transport",
    picked: true,
    leg: flight ? await findZones(leg) : await atCities(leg, values),
    connects: !!values.connects,
    modeKnown: !!mode,
  };
}

function foundStay({ values }: Extract<PastedBooking, { kind: "stay" }>): FoundStay {
  return {
    id: newId(),
    kind: "stay",
    picked: true,
    stay: {
      name: values.name ?? "",
      address: values.address ?? "",
      checkIn: values["check-in date"] ?? "",
      checkOut: values["checkout date"] ?? "",
      policyIn: values["check-in from"],
      policyOut: values["checkout by"],
      deadline: values["free cancellation until"],
      reference: values["confirmation number"] ?? "",
    },
  };
}

export async function readFound(bookings: PastedBooking[], trip: Trip, person: TravelerId): Promise<Found[]> {
  const found = await Promise.all(
    bookings.map((booking) =>
      booking.kind === "stay" ? foundStay(booking) : foundTransport(booking.values, trip, person),
    ),
  );
  return found.map((each) => ({ ...each, picked: !inTrip(trip, each) }));
}
