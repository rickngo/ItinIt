"use client";

import type { ReactNode } from "react";
import type { Trip } from "@/lib/model";
import { updateTripDetails } from "@/lib/planning";
import { MainTimeZone, PlaceAndDates, TripError } from "./TripFields";
import { useTripDetails } from "./useTripDetails";

export function EditTrip({
  initial,
  onSave,
  busy,
  extra,
}: {
  initial: Trip;
  extra: ReactNode;
  onSave: (trip: Trip) => Promise<void>;
  busy: boolean;
}) {
  const details = useTripDetails(initial);
  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        if (busy || !details.acceptPlace() || !details.acceptZone()) return;
        void details.save(async () => onSave(updateTripDetails(initial, details.values())));
      }}
      noValidate
      aria-busy={busy}
    >
      <PlaceAndDates details={details} />
      <MainTimeZone details={details} current={initial.timeZone} />
      {details.zone !== initial.timeZone && (
        <p>
          Plans keep their dates and times. Transport and bookings with a time zone of their own keep theirs.
        </p>
      )}
      <TripError>{details.error}</TripError>
      <footer>
        {extra}
        <button className="primary" disabled={busy}>
          {busy ? "Saving…" : "Save changes"}
        </button>
      </footer>
    </form>
  );
}
