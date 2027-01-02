import { useMap } from "@vis.gl/react-google-maps";
import { useEffect, useEffectEvent } from "react";
import type { Located } from "./usePositions";

const closest = 16;
const edge = { top: 44, right: 120, bottom: 44, left: 90 };

export function useFit(located: Located[], view: string, held: boolean) {
  const map = useMap();
  const fit = useEffectEvent(() => {
    const main = located.filter(({ pin }) => pin.kind !== "idea");
    const shown = main.length ? main : located;
    if (!map || held || !shown.length) return;
    const bounds = new google.maps.LatLngBounds();
    for (const { position } of shown) bounds.extend({ lat: position.latitude, lng: position.longitude });
    map.setOptions({ maxZoom: closest });
    map.fitBounds(bounds, edge);
    google.maps.event.addListenerOnce(map, "idle", () => map.setOptions({ maxZoom: null }));
  });
  const any = located.length > 0;
  useEffect(() => {
    fit();
  }, [map, any, view, held]);
}
