import { CalendarDays, Columns2, LogIn, LogOut } from "lucide-react";
import { quoteAmounts, sameDates } from "@/lib/accommodation";
import { differentStayDates, type HotelStay, stayOptions, stayStatus, type Trip } from "@/lib/model";
import { BookingMark } from "../ui/BookingMark";

/** The hotel a stay shows, or the area its compared hotels share. */
export function stayTitle(trip: Trip, stay: HotelStay) {
  const hotel = (id: string) => trip.activities.find((a) => a.id === id);
  const property = hotel(stay.activityId);
  const area = trip.regions.find((r) => r.id === property?.regionId)?.name;
  if (!stay.comparing) return { title: property?.name, area };
  const common = stayOptions(stay).every((o) => hotel(o.activityId)?.regionId === property?.regionId);
  return { title: (common && area) || "Compare hotels" };
}

/** What only the check-in night says, such as the total price. */
export function checkInNotes(stay: HotelStay) {
  if (stay.comparing) return {};
  const quote = stayOptions(stay).find((o) => o.activityId === stay.activityId)?.quote;
  return {
    warning: differentStayDates(stay) && "Check booking dates",
    total:
      quote && quoteAmounts(quote, stay).total + " total" + (sameDates(quote.dates, stay) ? "" : " · Review"),
  };
}

/** The hotels people leave on this day. */
export function CheckOuts({ names }: { names: string[] }) {
  return names.map((name, i) => (
    <span key={i} className="night-checkout" data-hint="Check out">
      <LogOut size={14} aria-hidden="true" /> {name}
    </span>
  ));
}

/** Whether a stay is booked, planned or still being compared. */
export function StayStatus({ stay }: { stay: HotelStay }) {
  const status = stayStatus(stay);
  return (
    <>
      {stay.comparing ? (
        <Columns2 size={16} />
      ) : status === "Booked" ? (
        <BookingMark mismatch={!!differentStayDates(stay)} />
      ) : (
        <CalendarDays size={16} />
      )}
      {status}
    </>
  );
}

/** One night of a stay. Every night names the hotel, and the first one marks check-in. */
export function NightCopy({
  trip,
  stay,
  day,
  checkOuts,
}: {
  trip: Trip;
  stay: HotelStay;
  day: string;
  checkOuts: string[];
}) {
  const { title, area } = stayTitle(trip, stay);
  const first = stay.checkIn === day;
  const { warning, total } = first ? checkInNotes(stay) : {};
  return (
    <span className="night-copy">
      <CheckOuts names={checkOuts} />
      <b>
        {first && !stay.comparing && <LogIn size={14} aria-hidden="true" data-hint="Check in" />}
        {title}
        {area && <small>{area}</small>}
      </b>
      <span>
        <StayStatus stay={stay} />
      </span>
      {warning && <strong className="booking-warning">{warning}</strong>}
      {total && <span>{total}</span>}
    </span>
  );
}
