"use client";

import { useState } from "react";
import { hasSeat, type LegId, type Trip } from "@/lib/model";
import { PeopleField } from "../ui/fields/PeopleField";
import { BookingWarning } from "../ui/marks/BookingWarning";
import type { LegField } from "./inspectLegs";
import { AnotherDay, ClearTimes, RepeatedHours, ZoneFields } from "./LegFields";
import { ModeField, serviceLabels, useModeDialog } from "./ModeFields";
import { RemoveLeg } from "./RemoveLeg";
import { TransportRoute } from "./TransportRoute";
import { bookingMismatch, isBooked } from "./bookedLegs";
import type { LegEditing, ModeEditing } from "./useLegDraft";

const extraFields: (LegField | undefined)[] = ["zone", "arrivalZone", "passengers"];

function BookingFields({ trip, draft: { leg, check, change } }: { trip: Trip; draft: LegEditing }) {
  const mismatch = bookingMismatch(trip, leg, check);
  return (
    <>
      <div className="fields">
        <label className="check">
          <input
            type="checkbox"
            checked={leg.booked}
            onChange={(e) => change((now) => ({ ...now, booked: e.target.checked }))}
          />
          Booked
        </label>
        <label>
          Confirmation number
          <input
            placeholder="Optional"
            autoComplete="off"
            value={leg.booked ? leg.reference : ""}
            onChange={(e) => change((now) => ({ ...now, booked: true, reference: e.target.value }))}
          />
        </label>
      </div>
      {mismatch && <small className="booking-warning">{mismatch}</small>}
      {!leg.booked && isBooked(trip, leg.id) && <BookingWarning reference={leg.reference} />}
    </>
  );
}

function ExtraFields({ draft }: { draft: LegEditing }) {
  const { trip, leg, check, change } = draft;
  return (
    <>
      <AnotherDay draft={draft} />
      <ZoneFields draft={draft} />
      <ClearTimes draft={draft} />
      {hasSeat(leg.mode.type) && (
        <label>
          Seat
          <input
            placeholder="Optional"
            value={leg.seat}
            onChange={(e) => change((now) => ({ ...now, seat: e.target.value }))}
          />
        </label>
      )}
      {trip.travelers.length > 1 && (
        <fieldset className="leg-travelers">
          <legend>Traveling</legend>
          <PeopleField
            trip={trip}
            ids={check.plan.travelerIds}
            field="passengers"
            onChange={(ids) => change((now) => ({ ...now, passengers: ids ?? null }))}
          />
        </fieldset>
      )}
      <label>
        Notes
        <textarea
          rows={3}
          placeholder="Optional"
          value={leg.notes}
          onChange={(e) => {
            const notes = e.target.value;
            change((now) => ({ ...now, notes }));
          }}
        />
      </label>
    </>
  );
}

export function LegForm({
  draft,
  saved,
  wrong,
  disabled,
  remove,
}: {
  draft: LegEditing & ModeEditing;
  saved: Trip;
  wrong?: string;
  disabled: boolean;
  remove: (id: LegId) => void;
}) {
  const [asked, setAsked] = useState(false);
  const modes = useModeDialog(draft);
  const { leg, change } = draft;
  const extra = asked || extraFields.some((field) => field && field === wrong);
  const type = leg.mode.type ?? "";
  return (
    <>
      <TransportRoute draft={draft} />
      <RepeatedHours draft={draft} />
      <div className="fields">
        <ModeField draft={draft} manage={modes.manage} />
        {type !== "Walking" && (
          <label>
            {serviceLabels[type] || "Service"}
            <input
              placeholder="Optional"
              autoComplete="off"
              value={leg.service}
              onChange={(e) => change((now) => ({ ...now, service: e.target.value }))}
            />
          </label>
        )}
      </div>
      <BookingFields trip={saved} draft={draft} />
      {extra && <ExtraFields draft={draft} />}
      <div className="leg-actions">
        <button
          type="button"
          className="activity-link"
          aria-expanded={extra}
          onClick={() => setAsked(!extra)}
        >
          {extra ? "Fewer details" : "More details"}
        </button>
        <RemoveLeg disabled={disabled} remove={() => remove(leg.id)} />
      </div>
      {modes.dialog}
    </>
  );
}
