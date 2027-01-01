"use client";

import type { TravelerId, Trip } from "@/lib/model";
import { useItineraryNames } from "../../travelers/ItineraryNames";

export function PeopleField({
  trip,
  ids,
  field,
  onChange,
}: {
  trip: Trip;
  ids?: TravelerId[];
  field: string;
  onChange: (ids?: TravelerId[]) => void;
}) {
  const names = useItineraryNames();
  const everyone = trip.travelers.map((person) => person.id);
  const chosen = ids ?? everyone;
  return trip.travelers.map((person, index) => (
    <label key={person.id} className="check">
      <input
        type="checkbox"
        data-field={index ? undefined : field}
        checked={chosen.includes(person.id)}
        onChange={(event) => {
          const next = everyone.filter((id) =>
            id === person.id ? event.target.checked : chosen.includes(id),
          );
          onChange(next.length === everyone.length ? undefined : next);
        }}
      />
      {names.get(person.id) ?? person.name}
    </label>
  ));
}
