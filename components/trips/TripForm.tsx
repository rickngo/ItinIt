"use client";

import { type FormEvent, type ReactNode, useRef, useState } from "react";
import type { Account } from "@/lib/cloud";
import { emptyTrip, isCalendarDate, newId, type Trip } from "@/lib/model";
import { updateTripDetails } from "@/lib/planning";
import { isTimeZone, timeZoneNames } from "@/lib/timeZones";
import { RequiredLabel } from "../ui/fields/RequiredLabel";
import { PlaceField, placeName } from "../ui/fields/PlaceField";
import { TimeZoneField } from "../ui/fields/TimeZoneField";
import { message } from "../ui/message";

export function TripForm({
  initial,
  onSave,
  busy,
  extra,
  account,
}: {
  account: Pick<Account, "id" | "first" | "preferred">;
  initial?: Trip;
  extra?: ReactNode;
  onSave: (trip: Trip) => Promise<void>;
  busy: boolean;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [destination, setDestination] = useState(initial?.destination ?? "");
  const [start, setStart] = useState(initial?.startDate ?? "");
  const [end, setEnd] = useState(initial?.endDate ?? "");
  const [zone, setZone] = useState(initial?.timeZone ?? "");
  const [choices, setChoices] = useState<string[]>([]);
  const [error, setError] = useState("");
  const tripId = useRef<string | null>(null);
  const sample = useRef<Trip | null>(null);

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
          : timeZone
            ? "Choose a valid destination time zone."
            : "Choose the destination’s time zone.",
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
      <PlaceField
        label="Destination"
        value={destination}
        placeholder="Florence, Italy"
        onType={setDestination}
        onPick={(place) => {
          setDestination(placeName(place));
          setChoices(place.zones);
          setZone(place.zones.length === 1 ? place.zones[0]! : "");
        }}
        onRecognize={(place) => {
          setChoices(place.zones);
          if (!zone && place.zones.length === 1) setZone(place.zones[0]!);
        }}
      />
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
        suggestedZones={initial ? [...choices, initial.timeZone] : choices}
      />
      {initial && zone !== initial.timeZone && (
        <p>
          Plans keep their dates and times. Transport and bookings with a time zone of their own keep theirs.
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
            onClick={() =>
              void save(async () => {
                const { newSampleTrip } = await import("@/lib/sampleTrip");
                return (sample.current ??= newSampleTrip({
                  id: account.id,
                  name: account.preferred || account.first,
                }));
              })
            }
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
