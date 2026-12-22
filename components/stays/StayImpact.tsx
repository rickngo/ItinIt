"use client";

import { dateRange, quoteAmounts, sameDates } from "@/lib/accommodation";
import { addDays, formatDate, samePeople, stayStatus, travelerNames } from "@/lib/model";
import { useItineraryNames } from "../travelers/ItineraryNames";
import type { StayFormState } from "./useStayForm";

/** What saving the stay changes: dates, prices, bookings and nights without a stay. */
export function StayImpact({ form }: { form: StayFormState }) {
  const {
    active,
    beforePrice,
    dates,
    guests,
    hotels,
    missing,
    multi,
    options,
    original,
    price,
    priceChanged,
    primary,
    property,
    stale,
    stay,
    trip,
    validDates,
  } = form;
  const labels = useItineraryNames();
  return (
    <div className="panel-summary stay-impact" role="status">
      {validDates ? (
        <>
          {original && !sameDates(original, dates) && <span>{dateRange(original)} → </span>}
          {dateRange(dates)} · {stayStatus(stay)}
          {multi && primary && " · " + primary.property.name}
          {beforePrice && priceChanged && (
            <div>
              {property.name} · {quoteAmounts(beforePrice, beforePrice.dates).total} →{" "}
              {price?.total ?? (active.quote ? "Check currency" : "Quote removed")}
            </div>
          )}
          {multi && <div>Dates apply to all {options.length} hotels.</div>}
          {original && !samePeople(original.travelerIds ?? trip.travelers.map((t) => t.id), guests) && (
            <div>Staying · {travelerNames(trip, guests, undefined, labels) || "Choose travelers"}</div>
          )}
          {!!missing.length && <strong>No stay yet · {missing.join(" / ")}</strong>}
          {stale
            .filter(
              (o) =>
                /^[A-Z]{3}$/.test(o.currency) &&
                o.quote!.dates.checkIn &&
                o.quote!.dates.checkOut > o.quote!.dates.checkIn,
            )
            .map((o) => (
              <strong key={o.activityId}>
                Review {o.property.name} · Original quote for {dateRange(o.quote!.dates)} ·{" "}
                {quoteAmounts(o.quote!, o.quote!.dates).total}
              </strong>
            ))}
          {original?.bookings.map((b) => {
            const name = hotels.find((a) => a.id === b.activityId)?.name;
            const keeping = stay.bookings.some((row) => row.activityId === b.activityId);
            return (
              <strong
                key={b.activityId}
                className={
                  keeping &&
                  sameDates(b.reserved ?? original, dates) &&
                  stay.activityId === original.activityId &&
                  !!stay.comparing === !!original.comparing &&
                  stay.bookings.find((row) => row.activityId === b.activityId)?.reference === b.reference
                    ? "reservation-detail"
                    : undefined
                }
              >
                {name} · {keeping ? "Reserved" : "Removing confirmation"} ·{" "}
                {dateRange(b.reserved ?? original)}. Your booking won’t change.
              </strong>
            );
          })}
        </>
      ) : (
        "Check the dates. Checkout must follow check-in and fall no later than " +
        formatDate(addDays(trip.endDate, 1)) +
        "."
      )}
    </div>
  );
}
