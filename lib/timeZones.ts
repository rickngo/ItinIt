import ianaZones from "./data/iana-zones.json";

export function timeZoneNames(): string[] {
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- An older browser has no list of time zones.
  const known = Intl.supportedValuesOf?.("timeZone") ?? [];
  return [
    "UTC",
    ...Array.from(new Set([...ianaZones, ...known]))
      .filter((zone) => zone !== "UTC")
      .sort(),
  ];
}

export function isTimeZone(value: string) {
  if (!/^[a-z][a-z0-9_+/-]*$/i.test(value)) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function zoneName(zone: string) {
  return zone.includes("/") ? zonePlace(zone) + " time" : zone;
}
export function zonePlace(zone: string) {
  return zone.split("/").at(-1)!.replaceAll("_", " ");
}
