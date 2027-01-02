import { useEffect, useEffectEvent, useRef, useState } from "react";
import { MapLimitError, openMapPlace, suggestMapPlaces } from "@/lib/cloud";
import type { MapSuggestion } from "@/lib/map/schema";
import { coordinatesIn, newId, type Trip } from "@/lib/model";
import { noteProblem } from "@/lib/problems";
import { attempt } from "../ui/attempt";
import { useSteady } from "../ui/hooks/useSteady";
import { createPause } from "../ui/timers";
import type { ChosenPlace } from "./chosenPlace";

const fewestLetters = 3;
const pause = 300;

type Found = { suggestions: MapSuggestion[]; limited?: boolean };

function useSuggestions(trip: Trip, words: string, session: string) {
  const [found, setFound] = useState<Found>({ suggestions: [] });
  const ask = useEffectEvent((): Promise<Found> =>
    attempt(async () => ({ suggestions: await suggestMapPlaces(trip, words, session) }), {
      failed: (error) => {
        const limited = error instanceof MapLimitError;
        if (!limited) noteProblem("Suggested places", error);
        return { suggestions: [], limited };
      },
    }),
  );
  useEffect(() => {
    if (words.length < fewestLetters) return;
    let current = true;
    const typing = createPause();
    typing.start(async () => {
      const answer = await ask();
      if (current) setFound(answer);
    }, pause);
    return () => {
      current = false;
      typing.stop();
    };
  }, [words]);
  return found;
}

export function useMapSuggestions(trip: Trip, choose: (place: ChosenPlace) => void) {
  const [words, setWords] = useState("");
  const [session, setSession] = useState(newId);
  const choosing = useRef<string>(undefined);
  const chosen = useSteady({ choose });
  const found = useSuggestions(trip, words, session);
  const { suggestions, limited } = words.length < fewestLetters ? { suggestions: [] } : found;

  function pick(placeId: string) {
    const place = suggestions.find((each) => each.placeId === placeId);
    if (!place) return;
    choosing.current = placeId;
    setWords("");
    setSession(newId());
    const { name, area } = place;
    chosen.choose({ name, placeId, location: area });
    void attempt(
      async () => {
        const { address, ...areas } = await openMapPlace(trip, placeId, session);
        if (choosing.current === placeId)
          chosen.choose({ name, placeId, location: address || area, ...areas });
      },
      { failed: (error) => noteProblem("Chosen place", error) },
    );
  }
  return {
    options: suggestions.map(({ placeId, name, area }) => ({
      id: placeId,
      text: (
        <span className="place-suggestion">
          {name} {area && <small>{area}</small>}
        </span>
      ),
    })),
    empty: limited ? "No suggestions for now. Try again tomorrow." : undefined,
    type: (text: string) => {
      choosing.current = undefined;
      setWords(coordinatesIn(text) ? "" : text.trim());
    },
    pick,
  };
}
