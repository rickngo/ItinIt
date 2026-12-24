import { useEffect, useEffectEvent, useState } from "react";
import { airportCode, type LegDraft } from "./journeyDraft";

let zones: Record<string, string> | undefined;

/** Loads the list of airports, which is too large for every visit to the planner. */
async function load() {
  try {
    zones ??= (await import("@/lib/data/airport-zones.json")).default;
  } catch {
    // The time zones can still be chosen by hand.
  }
}

const code = (location: string) => location.trim().toUpperCase();

/** The time zone at an airport, or nothing when it isn't one. */
export function airportZone(location: string) {
  return (zones && Object.hasOwn(zones, code(location)) && zones[code(location)]) || "";
}
/** Whether this could be an airport that the list hasn't arrived for yet. */
export const unknownAirport = (location: string) => !zones && airportCode(location);

/** Codes entered before the list arrived left their time zone empty. */
function withZones(l: LegDraft): LegDraft {
  if (l.mode.subcategory !== "Flight") return l;
  const start = l.start.zone || airportZone(l.from);
  const end = l.end.zone || airportZone(l.to);
  if (start === l.start.zone && end === l.end.zone) return l;
  return { ...l, start: { ...l.start, zone: start }, end: { ...l.end, zone: end } };
}

/** The time zones of a flight, which wait for the list if it has to load first. */
export async function findZones(l: LegDraft) {
  if (l.mode.subcategory === "Flight" && !zones && !(l.start.zone && l.end.zone)) await load();
  return withZones(l);
}

/** Loads the list and fills in what waited for it. Says whether it has arrived, or won't. */
export function useAirportZones(l: LegDraft, update: (l: LegDraft) => void) {
  const [ready, setReady] = useState(!!zones);
  const arrived = useEffectEvent(() => {
    const known = withZones(l);
    if (known !== l) update(known);
  });
  useEffect(() => {
    if (ready) return;
    let open = true;
    void load().then(() => {
      if (!open) return;
      setReady(true);
      arrived();
    });
    return () => {
      open = false;
    };
  }, [ready]);
  return ready;
}
