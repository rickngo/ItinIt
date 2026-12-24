"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Check } from "lucide-react";
import { dateRange, nightsLabel, quoteAmounts, sameDates } from "@/lib/accommodation";
import { areaLabel, formatDate, stayOptions } from "@/lib/model";
import type { ActivityDetails } from "../library/activityDetails";
import { policyLabel } from "../library/ActivityLines";
import { useWide } from "../ui/useMedia";
import type { StayPlan } from "./stayPlan";

/** The hotels of an open stay side by side, above the saved ones on the Stays page. */
export function StayComparison({
  plan: { stay },
  place,
  active,
  disabled,
  detailsOf,
  open,
  choose,
}: {
  plan: StayPlan;
  /** Where the page keeps room for it. */
  place: HTMLElement;
  active?: string;
  disabled: boolean;
  detailsOf: (id: string) => ActivityDetails;
  open: (id: string) => void;
  choose: (id?: string) => void;
}) {
  const chosen = stay.comparing ? undefined : stay.activityId;
  const wide = useWide();
  const section = useRef<HTMLElement>(null);
  // Reveal it once, without moving the keyboard out of the panel.
  useEffect(() => {
    const frame = requestAnimationFrame(() => section.current?.scrollIntoView({ block: "nearest" }));
    return () => cancelAnimationFrame(frame);
  }, [wide]);
  // Under a panel that covers the page, its list of hotels does the same.
  if (!wide) return null;
  return createPortal(
    <section ref={section} className="stay-comparison" aria-label="Compare hotels">
      <div className="buttons">
        <h3>{dateRange(stay) + " · " + nightsLabel(stay)}</h3>
        {chosen && (
          <button className="activity-link" type="button" disabled={disabled} onClick={() => choose()}>
            Leave undecided
          </button>
        )}
      </div>
      <div className="stay-options">
        {stayOptions(stay).map(({ activityId, quote, deadline, notes }) => {
          const { title, region, subRegion, activityNotes, ...hotel } = detailsOf(activityId).values;
          const price = quote && quoteAmounts(quote, stay);
          const booking = stay.bookings.find((b) => b.activityId === activityId);
          const selected = chosen === activityId;
          const hours = policyLabel(hotel);
          return (
            <article key={activityId} data-active={activityId === active}>
              <button
                className="activity-link"
                type="button"
                aria-label={"Open " + title}
                onClick={() => open(activityId)}
              >
                Open
              </button>
              <h4>{title}</h4>
              <small className="stay-area">{areaLabel(region, subRegion)}</small>
              <div>
                <b>{price?.total ?? "No price"}</b>
                {price && " total"}
              </div>
              {price && (
                <small>
                  {price.nightly} per night
                  {quote.fees === "unknown"
                    ? ""
                    : quote.fees === "extra"
                      ? " · Taxes extra"
                      : " · Taxes included"}
                </small>
              )}
              {quote && !sameDates(quote.dates, stay) && <strong>Price for {dateRange(quote.dates)}</strong>}
              {hours && <span>{hours[0]!.toUpperCase() + hours.slice(1)}</span>}
              {deadline && <span>Cancel by {formatDate(deadline)}</span>}
              {booking && <strong>Booked · {dateRange(booking.reserved ?? stay)}</strong>}
              {(notes || activityNotes) && <small>{notes || activityNotes}</small>}
              <button
                type="button"
                className={selected ? "primary" : "outline-new"}
                disabled={disabled || selected}
                onClick={() => choose(activityId)}
              >
                {selected ? (
                  <>
                    <Check size={16} />
                    Chosen
                  </>
                ) : (
                  "Choose " + title
                )}
              </button>
            </article>
          );
        })}
      </div>
    </section>,
    place,
  );
}
