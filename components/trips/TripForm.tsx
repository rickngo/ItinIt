"use client";

import { type FormEvent, type ReactNode, useRef, useState } from "react";
import { emptyTrip, isCalendarDate, newId, type Trip } from "@/lib/model";
import { updateTripDetails } from "@/lib/planning";
import { isTimeZone, timeZoneNames } from "@/lib/timeZones";
import { RequiredLabel } from "../ui/RequiredLabel";
import { TimeZoneField } from "../ui/TimeZoneField";
import { message } from "../ui/message";

export function TripForm({
  initial,
  homeZone,
  onSave,
  busy,
  extra,
}: {
  initial?: Trip;
  /** The time zone a new trip starts with. */
  homeZone?: string;
  extra?: ReactNode;
  onSave: (trip: Trip) => Promise<void>;
  busy: boolean;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [destination, setDestination] = useState(initial?.destination ?? "");
  const [start, setStart] = useState(initial?.startDate ?? "");
  const [end, setEnd] = useState(initial?.endDate ?? "");
  const [zone, setZone] = useState(
    () => initial?.timeZone ?? homeZone ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"),
  );
  const [error, setError] = useState("");
  const tripId = useRef<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!title.trim() || !destination.trim()) return setError("Add a trip name and destination.");
    if (!isCalendarDate(start) || !isCalendarDate(end) || start > end)
      return setError("Choose a start and end date in order.");
    const timeZone = zone.trim();
    if (!isTimeZone(timeZone)) {
      const listed = timeZoneNames().some((name) => name.toLowerCase() === timeZone.toLowerCase());
      return setError(
        listed
          ? `This browser cannot use ${timeZone}. Choose a different time zone.`
          : "Choose a valid destination time zone.",
      );
    }
    await save(() => {
      const details = {
        title: title.trim(),
        destination: destination.trim(),
        startDate: start,
        endDate: end,
        timeZone,
      };
      if (initial) return updateTripDetails(initial, details);
      tripId.current ??= newId();
      return emptyTrip({ ...details, id: tripId.current });
    });
  }

  async function save(build: () => Trip | Promise<Trip>) {
    setError("");
    try {
      await onSave(await build());
    } catch (failure) {
      setError(message(failure, "Couldn’t save this trip. Try again."));
    }
  }

  return (
    <form className="form" onSubmit={submit} noValidate aria-busy={busy}>
      <label>
        <RequiredLabel>Trip name</RequiredLabel>
        <input
          autoFocus
          data-autofocus
          required
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Summer in Italy"
        />
      </label>
      <label>
        <RequiredLabel>Destination</RequiredLabel>
        <input
          required
          value={destination}
          onChange={(event) => setDestination(event.target.value)}
          placeholder="Florence, Italy"
        />
      </label>
      <div className="fields">
        <label>
          <RequiredLabel>Start date</RequiredLabel>
          <input
            type="date"
            required
            value={start}
            onChange={(event) => {
              setStart(event.target.value);
              if (end < event.target.value) setEnd(event.target.value);
            }}
          />
        </label>
        <label>
          <RequiredLabel>End date</RequiredLabel>
          <input
            type="date"
            required
            min={start}
            value={end}
            onChange={(event) => setEnd(event.target.value)}
          />
        </label>
      </div>
      <TimeZoneField
        label="Destination time zone"
        value={zone}
        onChange={setZone}
        suggestedZones={initial ? [initial.timeZone] : undefined}
      />
      {initial && zone !== initial.timeZone && (
        <p>
          Plans keep their calendar dates and local times. Flights and bookings entered with a time zone keep
          their confirmed instants.
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <footer>
        {extra}
        {process.env.SAMPLE_TRIP && !initial && (
          <button
            type="button"
            className="outline-new footer-leading"
            disabled={busy}
            onClick={() => void save(async () => (await import("@/lib/sampleTrip")).newSampleTrip())}
          >
            Use sample trip
          </button>
        )}
        <button className="primary" disabled={busy}>
          {busy ? "Saving…" : initial ? "Save changes" : "Create trip"}
        </button>
      </footer>
    </form>
  );
}
