"use client";

import { ArrowLeft, type LucideIcon } from "lucide-react";
import type { Trip } from "@/lib/model";
import { mapConfigured } from "@/lib/map/key";
import type { ChosenPlace } from "../map/chosenPlace";
import { PlaceNameField } from "../map/PlaceNameField";

export function BackToSaved({ noun, back }: { noun: string; back: () => void }) {
  return (
    <button type="button" className="add-back" onClick={back}>
      <ArrowLeft size={16} aria-hidden="true" />
      {"Saved " + noun}
    </button>
  );
}

export function NameField({
  icon: Icon,
  placeholder,
  value,
  change,
  places,
}: {
  icon: LucideIcon;
  placeholder: string;
  value: string;
  change: (value: string) => void;
  places?: { trip: Trip; address?: string; choose: (place: ChosenPlace) => void };
}) {
  if (places && mapConfigured)
    return (
      <PlaceNameField
        {...{ placeholder, value }}
        {...places}
        icon={<Icon size={16} aria-hidden="true" />}
        type={change}
      />
    );
  return (
    <label className="search-input">
      <Icon size={16} aria-hidden="true" />
      <input
        aria-label="Name"
        data-field="name"
        placeholder={placeholder}
        autoComplete="off"
        value={value}
        onChange={(event) => change(event.target.value)}
      />
    </label>
  );
}
