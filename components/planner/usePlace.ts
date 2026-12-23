import { useEffect, useEffectEvent, useState } from "react";
import type { CloudTrip } from "@/lib/cloud";
import { askedPlace, type Place, setAddress } from "@/lib/address";

function openingPlace(cloud: CloudTrip[]): Place {
  const asked = askedPlace();
  if (asked && cloud.some((c) => c.trip.id === asked.trip)) return asked;
  let last: string | null = null;
  try {
    last = localStorage.getItem("itinit.active");
  } catch {
    // Without storage, open the first trip.
  }
  const { trip } =
    cloud.find((c) => c.trip.id === last) ?? cloud.find((c) => c.access.prompt || c.automatic) ?? cloud[0]!;
  return { trip: trip.id, section: "agenda" };
}

/** The open trip and section, which the address always matches. */
export function usePlace(cloud: CloudTrip[]) {
  const [place, setPlace] = useState(() => openingPlace(cloud));
  useEffect(() => {
    setAddress(place, true);
    try {
      localStorage.setItem("itinit.active", place.trip);
    } catch {
      // Then the plain address opens the first trip.
    }
  }, [place]);
  function go(next: Partial<Place>, replace = false) {
    // An edit can finish after the page has moved on, so start from the address.
    const target = { ...(askedPlace() ?? place), ...next };
    setAddress(target, replace);
    setPlace(target);
  }
  return { ...place, go };
}

/** Back and Forward. `arrive` says whether the page may move there. If not, the address returns. */
export function useBackButton(place: Place, arrive: (next: Place) => boolean) {
  const moved = useEffectEvent(() => {
    const next = askedPlace();
    if (!next || !arrive(next)) setAddress(place);
  });
  // Next.js hears Back first and can draw the page again before this does. A listener that
  // was replaced by then would never be called, so it stays the same one.
  useEffect(() => {
    const listen = () => moved();
    window.addEventListener("popstate", listen);
    return () => window.removeEventListener("popstate", listen);
  }, []);
}
