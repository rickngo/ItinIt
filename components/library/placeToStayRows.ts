import { nightCount, sameDates } from "@/lib/stays";
import { type ActivityId, type Stay, type SavedActivity } from "@/lib/model";
import { compare } from "./activityRows";
import { sure } from "@/lib/sure";

export const placeToStayOrders = [
  { value: "name", label: "Name" },
  { value: "price", label: "Price" },
  { value: "area", label: "Subregion" },
  { value: "saved", label: "Saved order" },
] as const satisfies { value: string; label: string }[];
export type PlaceToStayOrder = (typeof placeToStayOrders)[number]["value"];
export type PlaceToStayRow = { a: SavedActivity; regionName: string; stays: Stay[] };

export const staysAt = (stays: Stay[], placeToStay: ActivityId) =>
  stays.filter((stay) => stay.options.some((o) => o.activityId === placeToStay));

function roleOf(stay: Stay, placeToStay: ActivityId) {
  if (!stay.primaryActivityId) return "Option";
  return stay.primaryActivityId === placeToStay ? "" : "Backup";
}

export function reservations({ a, stays }: PlaceToStayRow) {
  return stays
    .map((stay) => {
      const { quote, deadline } = sure(stay.options.find((o) => o.activityId === a.id));
      const booked = stay.bookings.some((b) => b.activityId === a.id);
      const status = [roleOf(stay, a.id), booked && "Booked"].filter(Boolean).join(" · ") || "Planned";
      return { stay, booked, status, deadline, quote };
    })
    .sort((x, y) => compare(x.stay.checkIn, y.stay.checkIn));
}
export type Reservation = ReturnType<typeof reservations>[number];

function lowestRate(row: PlaceToStayRow) {
  const fromStays = reservations(row)
    .flatMap(({ quote, stay }) => {
      if (!quote || !sameDates(quote.dates, stay)) return [];
      const nights = quote.basis === "total" ? nightCount(stay) : 1;
      return [{ currency: quote.currency, amount: quote.amount / nights }];
    })
    .sort((a, b) => compare(a.currency, b.currency) || a.amount - b.amount)[0];
  if (fromStays) return fromStays;
  return row.a.nightlyPrice
    ? { currency: row.a.nightlyPrice.currency, amount: row.a.nightlyPrice.amount }
    : undefined;
}

export function sortPlacesToStay(rows: PlaceToStayRow[], order: PlaceToStayOrder, descending: boolean) {
  const direction = descending ? -1 : 1;
  const byName = (x: PlaceToStayRow, y: PlaceToStayRow) => compare(x.a.name, y.a.name);
  const byArea = (x: PlaceToStayRow, y: PlaceToStayRow) => compare(x.a.subRegion ?? "", y.a.subRegion ?? "");
  function byPrice(x: PlaceToStayRow, y: PlaceToStayRow) {
    const a = lowestRate(x);
    const b = lowestRate(y);
    if (a && b) return compare(a.currency, b.currency) || direction * (a.amount - b.amount);
    if (a) return -1;
    return b ? 1 : direction * byName(x, y);
  }
  switch (order) {
    case "saved":
      return descending ? rows.toReversed() : rows;
    case "price":
      return rows.toSorted(byPrice);
    case "area":
      return rows.toSorted((x, y) => direction * (byArea(x, y) || byName(x, y)));
    case "name":
      return rows.toSorted((x, y) => direction * byName(x, y));
  }
}
