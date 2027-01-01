"use client";

import { type ComponentProps, useRef, useState } from "react";
import { nameKey, sameName, leavesSubRegion, regionNames, subRegionNames, type Trip } from "@/lib/model";
import { SuggestField } from "../ui/fields/SuggestField";

export type Area = { region?: string; subRegion?: string };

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
  onChange: (area: Area, complete: boolean) => void;
} & Pick<ComponentProps<typeof SuggestField>, "label" | "hideLabel" | "input">) {
  const [typing, setTyping] = useState(false);
  const before = useRef(region);
  const value = field === "region" ? region : subRegion;
  const query = typing ? nameKey(value) : "";
  const names = field === "region" ? regionNames(trip) : subRegionNames(trip, region);
  const missing = field === "subRegion" && !region.trim();

  function complete(name: string) {
    setTyping(false);
    if (field === "subRegion") return onChange({ subRegion: name }, true);
    const leaves = leavesSubRegion(trip, subRegion, before.current, name);
    before.current = name;
    onChange({ region: name, ...(leaves ? { subRegion: "" } : {}) }, true);
  }
  const finish = () => {
    if (typing) complete(value);
  };
  return (
    <div className="area-field">
      <SuggestField
        {...props}
        dropdown
        help={
          field === "region" && !props.hideLabel
            ? "Often a city, with Subregion for a part of it, such as Kyoto and Gion"
            : undefined
        }
        field={field}
        value={value}
        input={{
          ...input,
          disabled: input?.disabled || missing,
          placeholder: missing && !props.hideLabel && !input?.disabled ? "Region first" : input?.placeholder,
        }}
        options={names
          .filter((name) => name.toLowerCase().includes(query) && !sameName(name, query))
          .map((name) => ({ id: name, text: name }))}
        onOpen={() => {
          if (!typing) before.current = region;
        }}
        onLeave={finish}
        onEnter={finish}
        onType={(name) => {
          setTyping(true);
          onChange({ [field]: name }, false);
        }}
        onPick={complete}
      />
    </div>
  );
}
