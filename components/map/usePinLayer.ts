import { useMap } from "@vis.gl/react-google-maps";
import { useEffect, useEffectEvent, useState } from "react";
import type { Point } from "./arrange";
import type { Located } from "./usePositions";

type Drawn = { points: Map<string, Point>; zoom: number };
type Layer = { container: HTMLElement; draw: () => void };

function addPinLayer(
  map: google.maps.Map,
  added: (layer?: Layer) => void,
  draw: (place: (at: google.maps.LatLngLiteral) => Point) => void,
) {
  const container = document.createElement("div");
  const overlay = new google.maps.OverlayView();
  overlay.onAdd = () => {
    overlay.getPanes()?.overlayMouseTarget.append(container);
    added({ container, draw: () => overlay.draw() });
  };
  overlay.onRemove = () => {
    container.remove();
    added();
  };
  overlay.draw = () => {
    const projection = overlay.getProjection() as google.maps.MapCanvasProjection | undefined;
    if (!projection) return;
    draw((at) => {
      const point = projection.fromLatLngToDivPixel(at);
      return { x: point?.x ?? 0, y: point?.y ?? 0 };
    });
  };
  overlay.setMap(map);
  return () => overlay.setMap(null);
}

export function usePinLayer(located: Located[]) {
  const map = useMap();
  const [layer, setLayer] = useState<Layer>();
  const [drawn, setDrawn] = useState<Drawn>({ points: new Map(), zoom: 0 });
  const draw = useEffectEvent((place: (at: google.maps.LatLngLiteral) => Point) =>
    setDrawn({
      points: new Map(
        located.map(({ pin, position: { latitude: lat, longitude: lng } }) => [pin.id, place({ lat, lng })]),
      ),
      zoom: map?.getZoom() ?? 0,
    }),
  );
  useEffect(() => {
    if (!map) return;
    return addPinLayer(map, setLayer, (place) => draw(place));
  }, [map]);
  const shown = located.map(({ pin, position }) => [pin.id, position.latitude, position.longitude].join());
  const drawnFor = shown.join(" ");
  useEffect(() => {
    layer?.draw();
  }, [layer, drawnFor]);
  return { container: layer?.container, ...drawn };
}
