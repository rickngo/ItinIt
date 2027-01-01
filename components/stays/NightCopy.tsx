import type { ReactNode } from "react";
import { CalendarDays, Columns2, LogIn, LogOut } from "lucide-react";
import { quoteAmounts, sameDates } from "@/lib/stays";
import {
  type ActivityId,
  differentStayDates,
  type Stay,
  sameName,
  stayStatus,
  type Trip,
  leadPlaceToStay,
} from "@/lib/model";
import { BookingMark } from "../ui/marks/BookingMark";

export function stayTitle(trip: Trip, stay: Stay) {
  const placeToStay = (id: ActivityId) => trip.activities.find((a) => a.id === id);
  const property = placeToStay(leadPlaceToStay(stay));
  const area = property?.region;
  if (!!stay.primaryActivityId) return { title: property?.name, area };
  const common = stay.options.every((o) => sameName(placeToStay(o.activityId)?.region, area));
  return { title: (common && area) || "Compare places to stay" };
}

export function checkInNotes(stay: Stay) {
  if (!stay.primaryActivityId) return {};
  const quote = stay.options.find((o) => o.activityId === stay.primaryActivityId)?.quote;
  return {
    warning: differentStayDates(stay) && "Check booking dates",
    total:
      quote && quoteAmounts(quote, stay).total + " total" + (sameDates(quote.dates, stay) ? "" : " · Review"),
  };
}

export function CheckOuts({ names }: { names: string[] }) {
  return names.map((name, i) => (
    <span key={i} className="night-checkout" data-hint="Check out">
      <LogOut size={14} aria-hidden="true" /> {name}
    </span>
  ));
}

export function StayStatus({ stay }: { stay: Stay }) {
  const status = stayStatus(stay);
  return (
    <>
      {!stay.primaryActivityId ? (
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

export function NightCopy({
  trip,
  stay,
  day,
  checkOuts,
  children,
}: {
  trip: Trip;
  stay: Stay;
  day: string;
  checkOuts: string[];
  children?: ReactNode;
}) {
  const { title, area } = stayTitle(trip, stay);
  const first = stay.checkIn === day;
  const { warning, total } = first ? checkInNotes(stay) : {};
  return (
    <span className="night-copy">
      <CheckOuts names={checkOuts} />
      <b>
        {first && !!stay.primaryActivityId && <LogIn size={14} aria-hidden="true" data-hint="Check in" />}
        {title}
        {area && <small>{area}</small>}
      </b>
      <span>
        <StayStatus stay={stay} />
      </span>
      {warning && <strong className="booking-warning">{warning}</strong>}
      {total && <span>{total}</span>}
      {children}
    </span>
  );
}
