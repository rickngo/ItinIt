import { useMap } from "@vis.gl/react-google-maps";
import { useEffect, useEffectEvent } from "react";
import type { Spot } from "@/lib/model";

const closest = 16;
const edge = { top: 44, right: 120, bottom: 44, left: 90 };

function useFit(spots: Spot[], view: string, held: boolean) {
  const map = useMap();
  const fit = useEffectEvent(() => {
    if (!map || held || !spots.length) return;
    const bounds = new google.maps.LatLngBounds();
    for (const { south, west, north, east } of spots) {
      bounds.extend({ lat: south, lng: west });
      bounds.extend({ lat: north, lng: east });
    }
    map.setOptions({ maxZoom: closest });
    map.fitBounds(bounds, edge);
    google.maps.event.addListenerOnce(map, "idle", () => map.setOptions({ maxZoom: null }));
  });
  const any = spots.length > 0;
  useEffect(() => {
    fit();
  }, [map, any, view, held]);
}

export function FitMap({ spots, view, held = false }: { spots: Spot[]; view: string; held?: boolean }) {
  useFit(spots, view, held);
  return null;
}
