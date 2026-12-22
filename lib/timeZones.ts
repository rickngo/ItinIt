import ianaZones from "./data/iana-zones.json";

export function timeZoneNames(): string[] {
  return [
    "UTC",
    ...Array.from(new Set([
      ...ianaZones,
      ...(Intl.supportedValuesOf?.("timeZone") ?? []),
    ]))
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

/** "Asia/Tokyo" reads as "Tokyo time". */
export function zoneName(zone: string) {
  return zone.includes("/") ? zonePlace(zone) + " time" : zone;
}
export function zonePlace(zone: string) {
  return zone.split("/").at(-1)!.replaceAll("_", " ");
}
