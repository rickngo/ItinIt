import { use, useEffect, useEffectEvent, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { MapLimitError, openMapPlace, suggestMapPlaces } from "@/lib/cloud";
import type { MapSuggestion } from "@/lib/map/schema";
import { coordinatesIn, newId, type Trip } from "@/lib/model";
import { noteProblem } from "@/lib/problems";
import { attempt } from "../ui/attempt";
import { useSteady } from "../ui/hooks/useSteady";
import { createPause } from "../ui/timers";
import { Arrivals } from "../ui/windows/arrivals";
import type { ChosenPlace } from "./chosenPlace";

const fewestLetters = 3;
const pause = 300;

type Found = { suggestions: MapSuggestion[]; limited?: boolean };

const nothing: Found = { suggestions: [] };

function useSuggestions(trip: Trip, session: string) {
  const [words, setWords] = useState("");
  const [found, setFound] = useState(nothing);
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
  function search(next: string) {
    setWords(next);
    if (next.length < fewestLetters) setFound(nothing);
  }
  return { found, search };
}

export function useMapSuggestions(trip: Trip, choose: (place: ChosenPlace) => void) {
  const [session, setSession] = useState(newId);
  const choosing = useRef<string>(undefined);
  const chosen = useSteady({ choose });
  const { whileArriving } = use(Arrivals);
  const { found, search } = useSuggestions(trip, session);
  const { suggestions, limited } = found;

  function pick(placeId: string) {
    const place = suggestions.find((each) => each.placeId === placeId);
    if (!place) return;
    choosing.current = placeId;
    search("");
    setSession(newId());
    const { name, area } = place;
    chosen.choose({ name, placeId, location: area });
    const arriving = attempt(
      async () => {
        const { address, ...areas } = await openMapPlace(trip, placeId, session);
        if (choosing.current === placeId)
          flushSync(() => chosen.choose({ name, placeId, location: address || area, ...areas }));
      },
      { failed: (error) => noteProblem("Chosen place", error) },
    );
    whileArriving(arriving);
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
      search(coordinatesIn(text) ? "" : text.trim());
    },
    pick,
  };
}
