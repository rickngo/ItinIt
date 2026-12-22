import { useEffect, useEffectEvent, useState } from "react";

let zones: Record<string, string> | undefined;

/** Loads the list of airports, which is too large for every visit to the planner. */
async function load() {
  zones ??= (await import("@/lib/data/airport-zones.json")).default;
}

const code = (location: string) => location.trim().toUpperCase();

/** The time zone at an airport, or nothing when it isn't one. */
function airportZone(location: string) {
  return (zones && Object.hasOwn(zones, code(location)) && zones[code(location)]) || "";
}

/** Looks up time zones by airport code. `arrived` runs once if the list had to load first. */
export function useAirportZones(arrived: () => void) {
  const [ready, setReady] = useState(!!zones);
  const onArrived = useEffectEvent(arrived);
  useEffect(() => {
    if (ready) return;
    let open = true;
    load().then(
      () => {
        if (!open) return;
        setReady(true);
        onArrived();
      },
      // The time zones can still be chosen by hand.
      () => {},
    );
    return () => {
      open = false;
    };
  }, [ready]);
  return { ready, airportZone };
}
