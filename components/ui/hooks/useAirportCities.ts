import { useEffect, useState } from "react";
import { airportCities } from "@/lib/airports";

/** Without the list, the days stay without the names of these cities. */
export function useAirportCities(needed: boolean) {
  const [known, setKnown] = useState(airportCities.now);
  useEffect(() => {
    if (known || !needed) return;
    let open = true;
    void airportCities.load().then(() => {
      if (open) setKnown(airportCities.now());
    });
    return () => {
      open = false;
    };
  }, [known, needed]);
  return known;
}
