"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { Place } from "@/lib/model";
import { searchPlaces } from "./searchPlaces";
import { SuggestField } from "./SuggestField";
import { sure } from "@/lib/sure";

export const placeName = ({ name, area }: Place) => (area ? name + ", " + area : name);

type Found = { query: string; places: Place[] };

function usePlaces(query: string, receive: (found: Found) => void) {
  const [found, setFound] = useState<Found>();
  const arrived = useEffectEvent(receive);
  useEffect(() => {
    if (!query) return;
    const request = new AbortController();
    // eslint-disable-next-line no-restricted-properties -- It searches once the typing pauses.
    const timer = window.setTimeout(async () => {
      const places = await searchPlaces(query, request.signal);
      if (!places) return;
      setFound({ query, places });
      arrived({ query, places });
    }, 120);
    return () => {
      window.clearTimeout(timer);
      request.abort();
    };
  }, [query]);
  return found;
}

export function PlaceField({
  label,
  field,
  value,
  placeholder,
  onType,
  onPick,
  onRecognize,
}: {
  label: string;
  field?: string;
  value: string;
  placeholder?: string;
  onType: (value: string) => void;
  onPick: (place: Place) => void;
  onRecognize: (place: Place) => void;
}) {
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);

  function recognize(result?: Found) {
    const text = value.trim().toLowerCase();
    const [first] = result?.query === value.trim() ? result.places : [];
    if (first && [first.name, placeName(first)].some((name) => name.toLowerCase() === text))
      onRecognize(first);
  }
  const found = usePlaces(query, (result) => {
    if (!focused) recognize(result);
  });
  const places = query && found ? found.places : [];

  return (
    <SuggestField
      label={label}
      field={field}
      value={value}
      input={{ placeholder }}
      options={places.map((place, i) => ({
        id: String(i),
        text: (
          <span>
            {place.name} {place.area && <small>{place.area}</small>}
          </span>
        ),
      }))}
      onOpen={() => {
        setFocused(true);
        setQuery("");
      }}
      onLeave={() => {
        setFocused(false);
        recognize(found);
      }}
      onType={(text) => {
        onType(text);
        setQuery(text.trim());
      }}
      onPick={(id) => {
        setQuery("");
        onPick(sure(places[Number(id)]));
      }}
    />
  );
}
