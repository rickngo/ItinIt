import { useMap } from "@vis.gl/react-google-maps";
import { useEffect, useEffectEvent, useRef } from "react";
import type { Spot } from "@/lib/model";

const closest = 16;
const edge = { top: 44, right: 120, bottom: 44, left: 90 };

type Fit = { spots: Spot[]; view: string; finding: boolean; held?: boolean };

function useFit({ spots, view, finding, held }: Fit) {
  const map = useMap();
  const fitted = useRef<string>(undefined);
  const fit = useEffectEvent(() => {
    if (!map || finding || !spots.length || fitted.current === view) return;
    if (held && fitted.current !== undefined) return;
    fitted.current = view;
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
  }, [map, any, view, finding, held]);
}

export function FitMap(fit: Fit) {
  useFit(fit);
  return null;
}
