import {
  addDays,
  attendees,
  daysBetween,
  formatDate,
  instantAt,
  flightLandings,
  pathFor,
  staysFor,
  stayStatus,
  tripDays,
  zoneForClock,
  type HotelStay,
  type StayOption,
  type Trip,
} from "./model";

export type Dates = Pick<HotelStay, "checkIn" | "checkOut">;
export const datesOf = ({ checkIn, checkOut }: Dates) => ({ checkIn, checkOut });
export const sameDates = (a: Dates, b: Dates) => a.checkIn === b.checkIn && a.checkOut === b.checkOut;
export const dateRange = (s: Dates) => formatDate(s.checkIn) + " – " + formatDate(s.checkOut);
export const nightCount = (s: Dates) => daysBetween(s.checkIn, s.checkOut);
export const nightsLabel = (s: Dates) => nightCount(s) + (nightCount(s) === 1 ? " night" : " nights");

export function defaultGuests(trip: Trip, person: string | undefined, day: string, arrival = "15:00") {
  if (!person || !trip.splits.length) return;
  const at = Date.parse(
    instantAt(day, arrival, zoneForClock(trip, day, arrival, flightLandings(trip, undefined, person))),
  );
  const split = trip.splits.find(
    (s) => Date.parse(s.time.start.instant) <= at && at < Date.parse(s.time.end.instant),
  );
  const group = split && pathFor(split, person);
  return group?.travelerIds.length ? group.travelerIds : undefined;
}

// A night belongs to the preceding evening. Convert BOTH bounds independently
// so the elapsed interval can be four or six hours on a clock-change night.
function overnightLeg(trip: Trip, day: string, person?: string) {
  const morning = addDays(day, 1);
  return trip.visits.find((v) => {
    const plan = v.plan;
    if (
      plan.kind !== "activity" ||
      !trip.activities.some((a) => a.id === plan.activityId && a.kind === "transport")
    )
      return false;
    if (person && trip.travelers.length && !attendees(trip, v).includes(person)) return false;
    const { start, end } = v.time;
    const zone = start.localZone ?? v.flightTime?.start.zone ?? start.zone;
    return (
      Date.parse(start.instant) <= Date.parse(instantAt(morning, "00:00", zone)) &&
      Date.parse(end.instant) >= Date.parse(instantAt(morning, "05:00", zone))
    );
  });
}

/** How a night's status reads. Trips keep the longer stored values. */
export function stayWord(status: string) {
  return status === "Needs accommodation"
    ? "No stay yet"
    : status === "No accommodation needed"
      ? "No stay needed"
      : status;
}

export function nightInfo(trip: Trip, day: string, person?: string) {
  const override =
    trip.nightOverrides.find((n) => n.day === day && n.travelerId === person) ??
    trip.nightOverrides.find((n) => n.day === day && !n.travelerId);
  const leg = overnightLeg(trip, day, person);
  const automatic = leg ? "In transit" : "Needs accommodation";
  return { override, leg, automatic, status: override?.status ?? automatic };
}

export function coverage(trip: Trip, person?: string) {
  const visible = staysFor(trip, person);
  return tripDays(trip).flatMap((day) => {
    const stays = visible.filter((s) => s.checkIn <= day && day < s.checkOut);
    if (!stays.length && day === trip.endDate) return [];
    const states = stays.map(stayStatus);
    const info = nightInfo(trip, day, person);
    const status = states.includes("Booked")
      ? "Booked"
      : states.includes("Planned")
        ? "Planned"
        : (states[0] ?? info.status);
    return [{ ...info, day, stays, status }];
  });
}

export function quoteAmounts(quote: NonNullable<StayOption["quote"]>, dates: Dates) {
  const nights = nightCount(dates);
  const total = quote.basis === "total" ? quote.amount : nights * quote.amount;
  const format = new Intl.NumberFormat("en", {
    style: "currency",
    currency: quote.currency,
    currencyDisplay: "code",
  });
  return { total: format.format(total), nightly: format.format(total / nights) };
}
