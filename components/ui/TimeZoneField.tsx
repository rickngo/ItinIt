"use client";

import { useMemo, useState } from "react";
import { isTimeZone, timeZoneNames } from "@/lib/timeZones";
import { SuggestField } from "./SuggestField";

const fallbackZones = [
  "UTC",
  "America/New_York",
  "America/Los_Angeles",
  "Europe/London",
  "Asia/Tokyo",
  "Australia/Sydney",
  "Asia/Singapore",
];

export function TimeZoneField({
  label,
  value,
  onChange,
  suggestedZones = [],
  field,
}: {
  /** Lets a form find this input to report a problem with it. */
  field?: string;
  label: string;
  value: string;
  onChange: (zone: string) => void;
  suggestedZones?: string[];
}) {
  const zones = useMemo(() => timeZoneNames(), []);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [deviceZone, setDeviceZone] = useState("");
  const terms = query
    .toLowerCase()
    .split(/[\s_/]+/)
    .filter(Boolean);
  const suggestions = new Map<string, string>();
  if (open && terms.length === 0) {
    for (const zone of [value, ...suggestedZones, deviceZone, ...fallbackZones]) {
      if (!isTimeZone(zone)) continue;
      const canonical = new Intl.DateTimeFormat("en", { timeZone: zone })
        .resolvedOptions()
        .timeZone.toLowerCase();
      if (!suggestions.has(canonical)) suggestions.set(canonical, zone);
      if (suggestions.size === 6) break;
    }
  }
  const options = terms.length
    ? zones.filter((zone) => terms.every((term) => zone.toLowerCase().includes(term)))
    : [...suggestions.values()];
  const suggested = options.map((zone) => ({ id: zone, text: zone }));
  const exact = suggested.find(({ id }) => id.toLowerCase() === value.toLowerCase());
  return (
    <SuggestField
      above
      label={label}
      field={field}
      value={value}
      options={suggested}
      empty="No matching time zones"
      whole={{ best: exact ?? (query ? suggested[0] : undefined) }}
      onOpen={() => {
        setDeviceZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
        setOpen(true);
        setQuery("");
      }}
      onLeave={() => setOpen(false)}
      onType={(text) => {
        onChange(text);
        setQuery(text);
      }}
      onPick={(zone) => {
        onChange(zone);
        setQuery("");
      }}
    />
  );
}
