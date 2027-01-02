import type { MapLook } from "./mapLook";

const looks = {
  light: {
    land: "#f1eee8",
    park: "#dbe6d1",
    water: "#bfd7e6",
    road: "#ffffff",
    edge: "#ddd8ce",
    rail: "#cbc6bd",
    text: "#6f6d67",
    halo: "#f6f3ee",
  },
  dark: {
    land: "#23272b",
    park: "#293830",
    water: "#1b3444",
    road: "#3b4147",
    edge: "#2b3035",
    rail: "#454a50",
    text: "#a3abb2",
    halo: "#1d2124",
  },
};

export const landOf = (look: MapLook) => looks[look].land;

export function mapStyles(look: MapLook): google.maps.MapTypeStyle[] {
  const { land, park, water, road, edge, rail, text, halo } = looks[look];
  const hidden = { stylers: [{ visibility: "off" }] };
  const color = (featureType: string, elementType: string, value: string) => ({
    featureType,
    elementType,
    stylers: [{ color: value }],
  });
  return [
    { elementType: "labels.icon", ...hidden },
    color("all", "geometry", land),
    color("all", "labels.text.fill", text),
    color("all", "labels.text.stroke", halo),
    { featureType: "administrative.land_parcel", ...hidden },
    { featureType: "poi", elementType: "labels", ...hidden },
    color("poi.park", "geometry", park),
    color("landscape.natural.landcover", "geometry", park),
    color("road", "geometry.fill", road),
    color("road", "geometry.stroke", edge),
    { featureType: "road.local", elementType: "labels", ...hidden },
    { featureType: "transit.station", elementType: "labels", ...hidden },
    color("transit.line", "geometry", rail),
    color("water", "geometry", water),
  ];
}
