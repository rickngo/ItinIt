import ianaZones from "./data/iana-zones.json";
import { lastOf } from "./sure";

export function timeZoneNames(): string[] {
  const browser: Partial<Pick<typeof Intl, "supportedValuesOf">> = Intl;
  const known = browser.supportedValuesOf?.("timeZone") ?? [];
  return [
    "UTC",
    ...Array.from(new Set([...ianaZones, ...known]))
      .filter((zone) => zone !== "UTC")
      .sort(),
  ];
}

// Outside: Building an Intl formatter costs far more than using one.
const knownZones = new Set<string>();

export function isTimeZone(value: string) {
  if (knownZones.has(value)) return true;
  if (!/^[a-z][a-z0-9_+/-]*$/i.test(value)) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    knownZones.add(value);
    return true;
  } catch {
    return false;
  }
}

export function zoneName(zone: string) {
  return zone.includes("/") ? zonePlace(zone) + " time" : zone;
}
function zonePlace(zone: string) {
  return lastOf(zone.split("/")).replaceAll("_", " ");
}
