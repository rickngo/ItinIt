import {
  type TravelerId,
  addDays,
  arrivesEarlier,
  daysBetween,
  formatDate,
  groupAt,
  guests,
  instantAt,
  localEndpoint,
  passengers,
  staysFor,
  stayStatus,
  timedLegs,
  travelClock,
  tripDays,
  zoneForClock,
  type NightlyPrice,
  type SavedActivity,
  type Stay,
  type StayOption,
  type Trip,
} from "./model";
import { firstOf } from "./sure";

export type Dates = Pick<Stay, "checkIn" | "checkOut">;
export const datesOf = ({ checkIn, checkOut }: Dates) => ({ checkIn, checkOut });
export const sameDates = (a: Dates, b: Dates) => a.checkIn === b.checkIn && a.checkOut === b.checkOut;
export const dateRange = (s: Dates) => formatDate(s.checkIn) + " – " + formatDate(s.checkOut);
export const nightCount = (s: Dates) => daysBetween(s.checkIn, s.checkOut);
export const nightsLabel = (s: Dates) => nightCount(s) + (nightCount(s) === 1 ? " night" : " nights");

export function defaultGuests(trip: Trip, person: TravelerId | undefined, day: string, arrival = "15:00") {
  return groupAt(
    trip,
    person,
    instantAt(day, arrival, zoneForClock(travelClock(trip, person), day, arrival)),
  );
}

function overnightLeg(trip: Trip, day: string, person?: TravelerId) {
  const morning = addDays(day, 1);
  return timedLegs(trip).find((leg) => {
    if (person && trip.travelers.length && !passengers(trip, leg).includes(person)) return false;
    const { start, end } = leg.time;
    const landedBefore = localEndpoint(start).date === day && localEndpoint(end).date <= day;
    if (landedBefore && arrivesEarlier(start, end)) return false;
    return (
      Date.parse(start.instant) <= Date.parse(instantAt(morning, "00:00", start.zone)) &&
      Date.parse(end.instant) >= Date.parse(instantAt(morning, "05:00", start.zone))
    );
  });
}

export function nightInfo(trip: Trip, day: string, person?: TravelerId) {
  const override =
    trip.nightOverrides.find((n) => n.day === day && n.travelerId === person) ??
    trip.nightOverrides.find((n) => n.day === day && !n.travelerId);
  const leg = overnightLeg(trip, day, person);
  const automatic = leg ? "In transit" : "No stay yet";
  return { override, leg, automatic, status: override?.status ?? automatic };
}

export function coverage(trip: Trip, person?: TravelerId) {
  const visible = staysFor(trip, person);
  return tripDays(trip).flatMap((day) => {
    const stays = visible.filter(covers(day));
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

export function changedNights(before: Trip, after: Trip) {
  const people = before.travelers.length ? before.travelers : [undefined];
  return people.flatMap((person) => {
    const then = new Map(coverage(after, person?.id).map(({ day, status }) => [day, status]));
    return coverage(before, person?.id).flatMap(({ day, status: from }) => {
      const to = then.get(day);
      return to && to !== from ? [{ person, day, from, to }] : [];
    });
  });
}

const covers = (day: string) => (stay: Stay) => stay.checkIn <= day && day < stay.checkOut;

export function withoutStay(trip: Trip, day: string) {
  const housed = new Set(trip.stays.filter(covers(day)).flatMap((stay) => guests(trip, stay)));
  const groups = new Map<string, ReturnType<typeof nightInfo> & { ids: TravelerId[] }>();
  for (const { id } of trip.travelers) {
    if (housed.has(id)) continue;
    const info = nightInfo(trip, day, id);
    const key = JSON.stringify([info.status, info.override?.reason, info.leg?.id]);
    const group = groups.get(key);
    if (group) group.ids.push(id);
    else groups.set(key, { ...info, ids: [id] });
  }
  return [...groups.values()];
}

const leastSettled = ["No stay yet", "Comparing", "Planned", "Booked", "In transit", "No stay needed"];

export function everyonesNights(trip: Trip) {
  return tripDays(trip).flatMap((day) => {
    const stays = trip.stays.filter(covers(day));
    if (!stays.length && day === trip.endDate) return [];
    const without = day === trip.endDate ? [] : withoutStay(trip, day);
    const states = [...stays.map(stayStatus), ...without.map((group) => group.status)];
    const status = firstOf(
      leastSettled.flatMap((kind) => states.find((state) => state.startsWith(kind)) ?? []),
    );
    return [{ ...nightInfo(trip, day), day, stays, without, status }];
  });
}

export function formatCurrency(amount: number, currency: string) {
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    currencyDisplay: "code",
  }).format(amount);
}

export function formatNightly(price: NightlyPrice) {
  return formatCurrency(price.amount, price.currency);
}

export function quoteFromPlace(
  place: Pick<SavedActivity, "nightlyPrice"> | undefined,
  dates: Dates,
): StayOption["quote"] {
  return place?.nightlyPrice ? { ...place.nightlyPrice, basis: "nightly", dates: datesOf(dates) } : undefined;
}

export function defaultCurrency(trip: Trip, stay?: Stay): string {
  const fromStay = stay?.options.find((o) => o.quote)?.quote?.currency;
  if (fromStay) return fromStay;
  const fromStays = trip.stays.flatMap((s) => s.options).find((o) => o.quote)?.quote?.currency;
  if (fromStays) return fromStays;
  return trip.activities.find((a) => a.nightlyPrice)?.nightlyPrice?.currency ?? "";
}

export function quoteAmounts(quote: NonNullable<StayOption["quote"]>, dates: Dates) {
  const nights = nightCount(dates);
  const total = quote.basis === "total" ? quote.amount : nights * quote.amount;
  return {
    total: formatCurrency(total, quote.currency),
    nightly: formatCurrency(total / nights, quote.currency),
  };
}
