import type { Page } from "@playwright/test";
import type { Wanted } from "../lib/map/schema";
import { pinAt, type Position, type Spot as SavedSpot } from "../lib/model";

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
      place.addEventListener("mousedown", () => this.slideWithMouse());
    }
    press(at: MouseEvent, pressed: (event: object) => void) {
      const { left, top, width, height } = this.place.getBoundingClientRect();
      const spot = this.from({ x: at.clientX - left - width / 2, y: at.clientY - top - height / 2 });
      pressed({ latLng: spot, stop() {} });
    }
    slideWithMouse() {
      const stop = new AbortController();
      const slide = ({ movementX, movementY }: MouseEvent) => {
        this.center = this.from({ x: -movementX, y: -movementY }).toJSON();
        this.draw();
      };
      document.addEventListener("mousemove", slide, { signal: stop.signal });
      document.addEventListener("mouseup", () => stop.abort(), { signal: stop.signal });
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
    from({ x, y }: { x: number; y: number }) {
      const scale = 2 ** this.zoom / 2;
      const spot = { lat: this.center.lat - y / scale, lng: this.center.lng + x / scale };
      return { toJSON: () => spot };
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
    getProjection = () => ({
      fromLatLngToDivPixel: (spot: Spot) => this.map?.at(spot),
      fromDivPixelToLatLng: (point: { x: number; y: number }) => this.map?.from(point),
    });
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
    addListener: (on: object, name: string, heard: (event: object) => void) => {
      if (!(on instanceof StandInMap) || name !== "click") return listener;
      const stop = new AbortController();
      on.getDiv().addEventListener("click", (at) => on.press(at, heard), { signal: stop.signal });
      return { remove: () => stop.abort() };
    },
    addListenerOnce: (_: object, __: string, done: () => void) => (setTimeout(done), listener),
    clearInstanceListeners() {},
  };
  const { google } = window as unknown as { google: { maps: Record<string, unknown> } };
  Object.assign(google.maps, {
    version: "3.60.0",
    Map: StandInMap,
    LatLngBounds: Bounds,
    Point: class {
      constructor(
        public x: number,
        public y: number,
      ) {}
    },
    OverlayView: Overlay,
    event,
    Settings: { getInstance: () => ({}) },
    importLibrary: () => Promise.resolve(google.maps),
  });
  (google.maps.__ib__ as () => void)();
}

export async function standInForGoogle(page: Page, find: (wanted: Wanted) => Position | SavedSpot | null) {
  const asked = { scripts: 0, positions: [] as Wanted[][] };
  await page.route("https://maps.googleapis.com/maps/api/js?*", (route) => {
    asked.scripts++;
    return route.fulfill({ contentType: "text/javascript", body: `(${standIn.toString()})()` });
  });
  await page.route("**/api/map/positions", (route) => {
    const { wanted } = route.request().postDataJSON() as { wanted: Wanted[] };
    asked.positions.push(wanted);
    return route.fulfill({
      json: {
        positions: wanted.map((one) => {
          const at = find(one);
          return at && "latitude" in at ? pinAt(at) : at;
        }),
        limited: false,
      },
    });
  });
  return asked;
}
