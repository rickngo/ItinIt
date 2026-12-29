import { useEffect, useState } from "react";
import { type CloudTrip, openingTrip } from "@/lib/cloud";
import { askedPlace, keepLastTrip, type Place, setAddress } from "@/lib/address";
import { useListener } from "../ui/hooks/useListener";

function openingPlace(cloud: CloudTrip[]): Place {
  const asked = askedPlace();
  if (asked && cloud.some((c) => c.trip.id === asked.trip)) return asked;
  return { trip: openingTrip(cloud).trip.id, section: "agenda" };
}

export function usePlace(cloud: CloudTrip[]) {
  const [place, setPlace] = useState(() => openingPlace(cloud));
  useEffect(() => {
    setAddress(place, true);
    keepLastTrip(place.trip);
  }, [place]);
  function go(next: Partial<Place>, replace = false) {
    const target = { ...(askedPlace() ?? place), ...next };
    setAddress(target, replace);
    setPlace(target);
  }
  return { ...place, go };
}

export function useBackButton(place: Place, arrive: (next: Place) => boolean) {
  // Next.js hears Back first and can draw the page again before this does. A listener that
  // was replaced by then would never be called, and this one stays the same.
  useListener("window", "popstate", () => {
    const next = askedPlace();
    if (!next || !arrive(next)) setAddress(place);
  });
}
