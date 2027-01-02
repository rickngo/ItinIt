import type { Page } from "@playwright/test";
import type { Position, Wanted } from "../lib/map/schema";

function standIn() {
  type Spot = { lat: number; lng: number };
  type Box = { spots: Spot[]; extend: (spot: Spot) => void };
  class Bounds implements Box {
    spots: Spot[] = [];
    extend(spot: Spot) {
      this.spots.push(spot);
    }
  }
  class StandInMap {
    zoom = 2;
    center = { lat: 0, lng: 0 };
    layers = new Set<Overlay>();
    pane = document.createElement("div");
    constructor(private place: HTMLElement) {
      this.pane.style.cssText = "position:absolute;left:50%;top:50%";
      place.append(this.pane);
    }
    getDiv = () => this.place;
    getZoom = () => this.zoom;
    getCenter = () => ({ toJSON: () => this.center });
    setOptions() {}
    setZoom(zoom: number) {
      this.zoom = zoom;
      this.draw();
    }
    moveCamera() {
      this.draw();
    }
    fitBounds({ spots }: Box) {
      if (!spots) return;
      const [lats, lngs] = [spots.map(({ lat }) => lat), spots.map(({ lng }) => lng)];
      this.center = {
        lat: (Math.min(...lats) + Math.max(...lats)) / 2,
        lng: (Math.min(...lngs) + Math.max(...lngs)) / 2,
      };
      this.setZoom(13);
    }
    at({ lat, lng }: Spot) {
      const scale = 2 ** this.zoom / 2;
      return { x: (lng - this.center.lng) * scale, y: (this.center.lat - lat) * scale };
    }
    draw() {
      for (const layer of this.layers) layer.draw();
    }
  }
  class Overlay {
    static preventMapHitsFrom() {}
    map: StandInMap | null = null;
    onAdd() {}
    onRemove() {}
    draw() {}
    getPanes = () => ({ overlayMouseTarget: this.map?.pane });
    getProjection = () => ({ fromLatLngToDivPixel: (spot: Spot) => this.map?.at(spot) });
    setMap(map: StandInMap | null) {
      if (!map) {
        this.map?.layers.delete(this);
        return this.onRemove();
      }
      this.map = map;
      setTimeout(() => {
        if (this.map !== map) return;
        map.layers.add(this);
        this.onAdd();
        this.draw();
      });
    }
  }
  const listener = { remove() {} };
  const event = {
    addListener: () => listener,
    addListenerOnce: (_: object, __: string, done: () => void) => (setTimeout(done), listener),
    clearInstanceListeners() {},
  };
  const { google } = window as unknown as { google: { maps: Record<string, unknown> } };
  Object.assign(google.maps, {
    version: "3.60.0",
    Map: StandInMap,
    LatLngBounds: Bounds,
    OverlayView: Overlay,
    event,
    Settings: { getInstance: () => ({}) },
    importLibrary: () => Promise.resolve(google.maps),
  });
  (google.maps.__ib__ as () => void)();
}

export async function standInForGoogle(page: Page, find: (wanted: Wanted) => Position | null) {
  const asked = { scripts: 0, positions: [] as Wanted[][] };
  await page.route("https://maps.googleapis.com/maps/api/js?*", (route) => {
    asked.scripts++;
    return route.fulfill({ contentType: "text/javascript", body: `(${standIn.toString()})()` });
  });
  await page.route("**/api/map/positions", (route) => {
    const { wanted } = route.request().postDataJSON() as { wanted: Wanted[] };
    asked.positions.push(wanted);
    return route.fulfill({ json: { positions: wanted.map(find), limited: false } });
  });
  return asked;
}
