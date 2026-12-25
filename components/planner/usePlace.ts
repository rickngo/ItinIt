import { useEffect, useEffectEvent, useState } from "react";
import type { CloudTrip } from "@/lib/cloud";
import { askedPlace, type Place, setAddress } from "@/lib/address";
import { keepStored, readStored } from "@/lib/storage";

const lastTrip = "itinit.active";

function openingPlace(cloud: CloudTrip[]): Place {
  const asked = askedPlace();
  if (asked && cloud.some((c) => c.trip.id === asked.trip)) return asked;
  const last = readStored(lastTrip);
  const { trip } =
    cloud.find((c) => c.trip.id === last) ?? cloud.find((c) => c.access.prompt || c.automatic) ?? cloud[0]!;
  return { trip: trip.id, section: "agenda" };
}

export function usePlace(cloud: CloudTrip[]) {
  const [place, setPlace] = useState(() => openingPlace(cloud));
  useEffect(() => {
    setAddress(place, true);
    keepStored(lastTrip, place.trip);
  }, [place]);
  function go(next: Partial<Place>, replace = false) {
    // An edit can finish after the page has moved on, so start from the address.
    const target = { ...(askedPlace() ?? place), ...next };
    setAddress(target, replace);
    setPlace(target);
  }
  return { ...place, go };
}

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
