"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { Place } from "@/lib/model";
import { SuggestField } from "./SuggestField";

/** "Kyoto, Japan" */
export const placeName = ({ name, area }: Place) => (area ? name + ", " + area : name);

/** A place, as free text or picked from the suggestions, which know its time zone. */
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
  /** The field was left with a place written out in full, without picking it. */
  onRecognize: (place: Place) => void;
}) {
  // Only what is typed gets suggestions, never the text a form opens with.
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; places: Place[] }>();
  const [focused, setFocused] = useState(false);
  const places = query && found ? found.places : [];

  function recognize(result = found) {
    const text = value.trim().toLowerCase();
    const [first] = result?.query === value.trim() ? result.places : [];
    if (first && [first.name, placeName(first)].some((name) => name.toLowerCase() === text))
      onRecognize(first);
  }
  const arrived = useEffectEvent((result: { query: string; places: Place[] }) => {
    if (!focused) recognize(result);
  });
  useEffect(() => {
    if (!query) return;
    const request = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const answer = await fetch("/api/places?q=" + encodeURIComponent(query), { signal: request.signal });
        if (!answer.ok) return;
        const result = { query, places: (await answer.json()) as Place[] };
        setFound(result);
        arrived(result);
      } catch {
        // The text stands on its own, and the time zone can be chosen by hand.
      }
    }, 120);
    return () => {
      window.clearTimeout(timer);
      request.abort();
    };
  }, [query]);

  return (
    <SuggestField
      label={label}
      field={field}
      value={value}
      placeholder={placeholder}
      below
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
        recognize();
      }}
      onType={(text) => {
        onType(text);
        setQuery(text.trim());
      }}
      onPick={(id) => {
        setQuery("");
        onPick(places[Number(id)]!);
      }}
    />
  );
}
