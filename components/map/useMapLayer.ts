import { useMap } from "@vis.gl/react-google-maps";
import { useEffect, useState } from "react";
import type { Position } from "@/lib/model";
import type { Point } from "./arrange";

type Drawn = { place: (position: Position) => Point; positionAt: (point: Point) => Position; zoom: number };

const drawnWith = (projection: google.maps.MapCanvasProjection, zoom: number): Drawn => ({
  zoom,
  place: ({ latitude: lat, longitude: lng }) => {
    const point = projection.fromLatLngToDivPixel({ lat, lng });
    return { x: point?.x ?? 0, y: point?.y ?? 0 };
  },
  positionAt: ({ x, y }) => {
    const { lat = 0, lng = 0 } = projection.fromDivPixelToLatLng(new google.maps.Point(x, y))?.toJSON() ?? {};
    return { latitude: lat, longitude: lng };
  },
});

function addLayer(
  map: google.maps.Map,
  added: (container?: HTMLElement) => void,
  draw: (drawn: Drawn) => void,
) {
  const container = document.createElement("div");
  const overlay = new google.maps.OverlayView();
  overlay.onAdd = () => {
    overlay.getPanes()?.overlayMouseTarget.append(container);
    added(container);
  };
  overlay.onRemove = () => {
    container.remove();
    added();
  };
  overlay.draw = () => {
    const projection = overlay.getProjection() as google.maps.MapCanvasProjection | undefined;
    if (projection) draw(drawnWith(projection, map.getZoom() ?? 0));
  };
  overlay.setMap(map);
  return () => overlay.setMap(null);
}

export function useMapLayer() {
  const map = useMap();
  const [container, setContainer] = useState<HTMLElement>();
  const [drawn, setDrawn] = useState<Drawn>();
  useEffect(() => {
    if (!map) return;
    return addLayer(map, setContainer, setDrawn);
  }, [map]);
  return container && drawn && { container, ...drawn };
}
