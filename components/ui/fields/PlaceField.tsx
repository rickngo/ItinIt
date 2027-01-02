"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { sameName, type Place, type PlaceKind } from "@/lib/model";
import { searchPlaces } from "./searchPlaces";
import { createPause } from "../timers";
import { SuggestField } from "./SuggestField";
import { sure } from "@/lib/sure";

export const placeName = ({ name, area }: Place) => (area ? name + ", " + area : name);

type Found = { query: string; places: Place[] };

function usePlaces(query: string, kind: PlaceKind, receive: (found: Found) => void) {
  const [found, setFound] = useState<Found>();
  const arrived = useEffectEvent(receive);
  useEffect(() => {
    if (!query) return;
    const request = new AbortController();
    const typing = createPause();
    typing.start(async () => {
      const places = await searchPlaces(query, kind, request.signal);
      if (!places) return;
      setFound({ query, places });
      arrived({ query, places });
    }, 120);
    return () => {
      typing.stop();
      request.abort();
    };
  }, [query, kind]);
  return found;
}

export function PlaceField({
  label,
  field,
  kind,
  done,
  value,
  placeholder,
  onType,
  onPick,
  onRecognize,
  onDone,
}: {
  label: string;
  field?: string;
  kind: PlaceKind;
  done?: boolean;
  value: string;
  placeholder?: string;
  onType: (value: string) => void;
  onPick: (place: Place) => void;
  onRecognize?: (place: Place) => void;
  onDone?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);

  function recognize(result?: Found) {
    const known = result?.query === value.trim() ? result.places : [];
    const first = known.find((place) => !place.airport);
    if (first && [first.name, placeName(first)].some((name) => sameName(name, value))) onRecognize?.(first);
  }
  const found = usePlaces(query, kind, (result) => {
    if (!focused) recognize(result);
  });
  const places = query && found ? found.places : [];
  const options = places.map((place, i) => ({
    id: String(i),
    text: (
      <span className={place.airport && "place-suggestion"}>
        {place.name} {place.area && <small>{place.area}</small>}
      </span>
    ),
  }));

  return (
    <SuggestField
      label={label}
      field={field}
      value={value}
      input={{ placeholder }}
      options={options}
      whole={done === false ? { best: found?.query === query ? options[0] : undefined } : undefined}
      onOpen={() => {
        setFocused(true);
        setQuery("");
      }}
      onLeave={() => {
        setFocused(false);
        recognize(found);
        onDone?.();
      }}
      onEnter={onDone}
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
