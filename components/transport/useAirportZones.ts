import { useEffect, useEffectEvent, useState } from "react";
import { airportZones } from "@/lib/airports";
import { airportCode, type LegDraft } from "./transportDraft";

const code = (location: string) => location.trim().toUpperCase();

export function airportZone(location: string) {
  const zones = airportZones.now();
  return (zones && Object.hasOwn(zones, code(location)) && zones[code(location)]) || "";
}
export const unknownAirport = (location: string) => !airportZones.now() && airportCode(location);

export function withZones(l: LegDraft): LegDraft {
  if (l.mode.type !== "Flight") return l;
  const start = l.start.zone || airportZone(l.from);
  const end = l.end.zone || airportZone(l.to);
  if (start === l.start.zone && end === l.end.zone) return l;
  return { ...l, start: { ...l.start, zone: start }, end: { ...l.end, zone: end } };
}

export const lacksZones = (l: LegDraft) =>
  l.mode.type === "Flight" && !airportZones.now() && !(l.start.zone && l.end.zone);

export async function findZones(l: LegDraft) {
  if (lacksZones(l)) await airportZones.load();
  return withZones(l);
}

export function useAirportZones(l: LegDraft, update: (l: LegDraft) => void) {
  const [ready, setReady] = useState(() => !!airportZones.now());
  const arrived = useEffectEvent(() => {
    const known = withZones(l);
    if (known !== l) update(known);
  });
  useEffect(() => {
    if (ready) return;
    let open = true;
    void airportZones.load().then(() => {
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
