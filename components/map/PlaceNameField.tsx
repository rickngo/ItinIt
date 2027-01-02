"use client";

import type { ReactNode } from "react";
import type { Trip } from "@/lib/model";
import { SuggestField } from "../ui/fields/SuggestField";
import type { ChosenPlace } from "./chosenPlace";
import { useMapSuggestions } from "./useMapSuggestions";

export function PlaceNameField({
  trip,
  icon,
  placeholder,
  value,
  address,
  type,
  choose,
}: {
  trip: Trip;
  icon: ReactNode;
  placeholder: string;
  value: string;
  address?: string;
  type: (text: string) => void;
  choose: (place: ChosenPlace) => void;
}) {
  const { type: search, pick, ...suggestions } = useMapSuggestions(trip, choose);
  return (
    <>
      <SuggestField
        {...suggestions}
        label="Name"
        hideLabel
        optional
        field="name"
        credit="Google Maps"
        icon={icon}
        input={{ placeholder }}
        value={value}
        onType={(text) => {
          type(text);
          search(text);
        }}
        onPick={pick}
      />
      <p className="chosen-address" aria-live="polite">
        {address}
      </p>
    </>
  );
}
