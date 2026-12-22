"use client";

import { RequiredLabel } from "./RequiredLabel";
import { useEffect, useId, useMemo, useState } from "react";
import { isTimeZone, timeZoneNames } from "@/lib/timeZones";
import "./search-field.css";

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
  const id = useId();
  const listId = `${id}-options`;
  const zones = useMemo(timeZoneNames, []);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const [deviceZone, setDeviceZone] = useState("");
  const terms = query.toLowerCase().split(/[\s_/]+/).filter(Boolean);
  const suggestions = new Map<string, string>();
  if (open && terms.length === 0) {
    for (const zone of [value, ...suggestedZones, deviceZone, ...fallbackZones]) {
      if (!isTimeZone(zone)) continue;
      const canonical = new Intl.DateTimeFormat("en", { timeZone: zone })
        .resolvedOptions().timeZone.toLowerCase();
      if (!suggestions.has(canonical)) suggestions.set(canonical, zone);
      if (suggestions.size === 6) break;
    }
  }
  const options = terms.length
    ? zones.filter((zone) => terms.every((term) => zone.toLowerCase().includes(term)))
    : [...suggestions.values()];
  const activeId = open && options[active] ? `${listId}-${active}` : undefined;

  useEffect(() => {
    if (activeId)
      document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  function select(zone: string) {
    onChange(zone);
    setOpen(false);
    setQuery("");
    setActive(-1);
  }

  return (
    <div className="search-field">
      <label htmlFor={id}>
        <RequiredLabel>{label}</RequiredLabel>
        <input
          id={id}
          role="combobox"
          data-field={field}
          required
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={activeId}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={value}
          onFocus={(event) => {
            event.target.select();
            setDeviceZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
            setOpen(true);
            setQuery("");
            setActive(-1);
          }}
          onBlur={() => setOpen(false)}
          onClick={() => {
            if (!open) setQuery("");
            setOpen(true);
          }}
          onChange={(event) => {
            onChange(event.target.value);
            setQuery(event.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onKeyDown={(event) => {
            const move =
              event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
            if (move) {
              event.preventDefault();
              setOpen(true);
              if (!open) setQuery("");
              setActive(open ? Math.max(0, Math.min(options.length - 1, active + move)) : 0);
            } else if (open && event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
            } else if (open && event.key === "Enter") {
              const exact = options.find(
                (zone) => zone.toLowerCase() === value.toLowerCase(),
              );
              const selected = options[active] ?? exact ?? (query ? options[0] : undefined);
              if (selected) {
                event.preventDefault();
                select(selected);
              }
            }
          }}
        />
      </label>
      {open && (
        <ul
          className="search-field-list"
          id={listId}
          role="listbox"
          aria-label={label}
        >
          {!options.length && <li role="presentation">No matching time zones</li>}
          {options.map((zone, index) => (
            <li
              key={zone}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => select(zone)}
            >
              {zone}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
