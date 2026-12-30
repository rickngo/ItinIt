import { useEffect, useState } from "react";

let cities: Record<string, string> | undefined;

/** Loads the cities of all airports, which is too much for a trip without flights. */
async function load() {
  try {
    cities ??= (await import("@/lib/data/airport-cities.json")).default;
  } catch {
    // The days then stay without the names of these cities.
  }
}

export function useAirportCities(needed: boolean) {
  const [known, setKnown] = useState(cities);
  useEffect(() => {
    if (known || !needed) return;
    let open = true;
    void load().then(() => {
      if (open) setKnown(cities);
    });
    return () => {
      open = false;
    };
  }, [known, needed]);
  return known;
}
