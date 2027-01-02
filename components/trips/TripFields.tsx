import { PlaceField, placeName } from "../ui/fields/PlaceField";
import { RequiredLabel } from "../ui/fields/RequiredLabel";
import { TimeZoneField } from "../ui/fields/TimeZoneField";
import type { TripDetails } from "./useTripDetails";
import { firstOf } from "@/lib/sure";
import { DateInput } from "../ui/fields/DateInput";

export function PlaceAndDates({ details }: { details: TripDetails }) {
  const { title, setTitle, destination, setDestination, start, setStart, end, setEnd } = details;
  const { zone, setZone, setChoices } = details;
  return (
    <>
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
        kind="town"
        label="Destination"
        value={destination}
        placeholder="Florence, Italy"
        onType={setDestination}
        onPick={(place) => {
          setDestination(placeName(place));
          setChoices(place.zones);
          setZone(place.zones.length === 1 ? firstOf(place.zones) : "");
        }}
        onRecognize={(place) => {
          setChoices(place.zones);
          if (!zone && place.zones.length === 1) setZone(firstOf(place.zones));
        }}
      />
      <div className="fields">
        <label>
          <RequiredLabel>Start date</RequiredLabel>
          <DateInput
            required
            value={start}
            onChange={(day) => {
              setStart(day);
              if (end < day) setEnd(day);
            }}
          />
        </label>
        <label>
          <RequiredLabel>End date</RequiredLabel>
          <DateInput required min={start} value={end} onChange={setEnd} />
        </label>
      </div>
    </>
  );
}

export function MainTimeZone({ details, current }: { details: TripDetails; current?: string }) {
  const { zone, setZone, choices } = details;
  return (
    <TimeZoneField
      label="Main time zone"
      value={zone}
      onChange={setZone}
      suggestedZones={current ? [...choices, current] : choices}
    />
  );
}

export function TripError({ children }: { children: string }) {
  if (!children) return null;
  return (
    <p role="alert" className="error">
      {children}
    </p>
  );
}
