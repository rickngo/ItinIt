"use client";

import {
  APILoadingStatus,
  APIProvider,
  Map,
  type MapProps,
  useApiLoadingStatus,
  useMap,
} from "@vis.gl/react-google-maps";
import { Minus, Plus } from "lucide-react";
import { type ReactNode, use } from "react";
import { mapKey } from "@/lib/map/key";
import { MapLookNow } from "./mapLook";
import { MapNotice } from "./MapNotice";
import { landOf, mapStyles } from "./mapStyles";
import type { MapOpening } from "./useMapOpening";

const world = { lat: 20, lng: 10 };

function ZoomButtons() {
  const map = useMap();
  const zoom = (by: number) => map?.setZoom((map.getZoom() ?? 0) + by);
  return (
    <div className="map-zoom">
      <button type="button" aria-label="Zoom in" data-hint="Zoom in" onClick={() => zoom(1)}>
        <Plus size={16} aria-hidden="true" />
      </button>
      <button type="button" aria-label="Zoom out" data-hint="Zoom out" onClick={() => zoom(-1)}>
        <Minus size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

type Shown = { onMap: ReactNode; controls?: ReactNode; press?: MapProps["onClick"] };

function GoogleMap({ onMap, controls, press }: Shown) {
  const look = use(MapLookNow);
  const status = useApiLoadingStatus();
  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE)
    return <MapNotice>The map can’t be reached right now.</MapNotice>;
  return (
    <>
      <Map
        reuseMaps
        className="google-map"
        defaultCenter={world}
        defaultZoom={2}
        styles={mapStyles(look)}
        backgroundColor={landOf(look)}
        disableDefaultUI
        clickableIcons={false}
        gestureHandling="greedy"
        onClick={press}
      >
        {onMap}
      </Map>
      {controls}
      <ZoomButtons />
    </>
  );
}

export function MapFrame({
  opening,
  finding,
  children,
  ...shown
}: Shown & { opening: MapOpening; finding: boolean; children?: ReactNode }) {
  const look = use(MapLookNow);
  return (
    <section
      className="trip-map"
      aria-label="Map"
      style={{ background: landOf(look) }}
      aria-busy={opening.state === "waiting" || finding}
    >
      {opening.state === "allowed" && (
        <APIProvider apiKey={mapKey} language="en">
          <GoogleMap {...shown} />
        </APIProvider>
      )}
      {opening.state === "limited" && (
        <MapNotice>The map’s limit for today is reached. It’s back tomorrow.</MapNotice>
      )}
      {opening.state === "failed" && (
        <MapNotice retry={opening.retry}>The map can’t be reached right now.</MapNotice>
      )}
      {children}
    </section>
  );
}
