"use client";

import { type ComponentProps, useEffect, useEffectEvent, useRef, useState } from "react";
import { leavesSubRegion, regionNames, subRegionNames, type Trip } from "@/lib/model";
import { SuggestField } from "../ui/SuggestField";

export type Area = { region?: string; subRegion?: string };

/**
 * A region or subregion. It opens on every existing one, and typing narrows them or adds another.
 * A subregion belongs to a region, so it waits until there is one.
 */
export function AreaField({
  trip,
  field,
  region,
  subRegion,
  onChange,
  input,
  ...props
}: {
  trip: Trip;
  field: "region" | "subRegion";
  region: string;
  subRegion: string;
  /** Gets each keystroke, and the complete value once the field is left. */
  onChange: (area: Area, complete: boolean) => void;
} & Pick<ComponentProps<typeof SuggestField>, "label" | "placeholder" | "hideLabel" | "input">) {
  const [typing, setTyping] = useState(false);
  const before = useRef(region);
  const value = field === "region" ? region : subRegion;
  const query = typing ? value.trim().toLowerCase() : "";
  const names = field === "region" ? regionNames(trip) : subRegionNames(trip, region);
  const missing = field === "subRegion" && !region.trim();

  function complete(name: string) {
    setTyping(false);
    if (field === "subRegion") return onChange({ subRegion: name }, true);
    const leaves = leavesSubRegion(trip, subRegion, before.current, name);
    before.current = name;
    onChange({ region: name, ...(leaves ? { subRegion: "" } : {}) }, true);
  }
  // A field that disappears, as when its panel closes, is never left.
  const finish = useEffectEvent(() => {
    if (typing) complete(value);
  });
  useEffect(() => () => finish(), []);
  return (
    <div
      className="area-field"
      onKeyDown={(event) => {
        if (typing && (event.key === "Enter" || event.key === "Tab")) complete(value);
      }}
    >
      <SuggestField
        {...props}
        dropdown
        field={field}
        value={value}
        placeholder={missing && !props.hideLabel && !input?.disabled ? "Region first" : props.placeholder}
        input={{ ...input, disabled: input?.disabled || missing }}
        options={names
          .filter((name) => name.toLowerCase().includes(query) && name.toLowerCase() !== query)
          .map((name) => ({ id: name, text: name }))}
        onOpen={() => {
          if (!typing) before.current = region;
        }}
        onLeave={() => {
          if (typing) complete(value);
        }}
        onType={(name) => {
          setTyping(true);
          onChange({ [field]: name }, false);
        }}
        onPick={complete}
      />
    </div>
  );
}
