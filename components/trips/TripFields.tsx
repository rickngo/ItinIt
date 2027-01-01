import { PlaceField, placeName } from "../ui/fields/PlaceField";
import { RequiredLabel } from "../ui/fields/RequiredLabel";
import { TimeZoneField } from "../ui/fields/TimeZoneField";
import type { TripDetails } from "./useTripDetails";
import { firstOf } from "@/lib/sure";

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
