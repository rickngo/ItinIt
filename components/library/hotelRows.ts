import { nightCount, sameDates } from "@/lib/accommodation";
import { type HotelStay, type SavedActivity, stayOptions } from "@/lib/model";
import { compare } from "./activityRows";

export const hotelOrders = [
  { value: "saved", label: "Saved order" },
  { value: "name", label: "Name" },
  { value: "price", label: "Price" },
  { value: "area", label: "Subregion" },
] as const satisfies { value: string; label: string }[];
export type HotelOrder = (typeof hotelOrders)[number]["value"];
export type HotelRow = { a: SavedActivity; regionName: string; stays: HotelStay[] };

function roleOf(stay: HotelStay, hotel: string) {
  if (stay.comparing) return "Option";
  return stay.activityId === hotel ? "" : "Backup";
}

export function reservations({ a, stays }: HotelRow) {
  return stays
    .map((stay) => {
      const { quote, deadline } = stayOptions(stay).find((o) => o.activityId === a.id)!;
      const booked = stay.bookings.some((b) => b.activityId === a.id);
      const status = [roleOf(stay, a.id), booked && "Booked"].filter(Boolean).join(" · ") || "Planned";
      return { stay, booked, status, deadline, quote };
    })
    .sort((x, y) => compare(x.stay.checkIn, y.stay.checkIn));
}
export type Reservation = ReturnType<typeof reservations>[number];

// Keep currencies separate. Only compare amounts quoted for the current dates.
function lowestRate(row: HotelRow) {
  return reservations(row)
    .flatMap(({ quote, stay }) => {
      if (!quote || !sameDates(quote.dates, stay)) return [];
      const nights = quote.basis === "total" ? nightCount(stay) : 1;
      return [{ currency: quote.currency, amount: quote.amount / nights }];
    })
    .sort((a, b) => compare(a.currency, b.currency) || a.amount - b.amount)[0];
}

export function sortHotels(rows: HotelRow[], order: HotelOrder, descending: boolean) {
  const direction = descending ? -1 : 1;
  const byName = (x: HotelRow, y: HotelRow) => compare(x.a.name, y.a.name);
  const byArea = (x: HotelRow, y: HotelRow) => compare(x.a.subRegion ?? "", y.a.subRegion ?? "");
  function byPrice(x: HotelRow, y: HotelRow) {
    const a = lowestRate(x);
    const b = lowestRate(y);
    if (a && b) return compare(a.currency, b.currency) || direction * (a.amount - b.amount);
    // Hotels without a price stay last in both directions.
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
