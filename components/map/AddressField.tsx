"use client";

import type { ComponentProps } from "react";
import type { Trip } from "@/lib/model";
import { SuggestField } from "../ui/fields/SuggestField";
import type { ChosenPlace } from "./chosenPlace";
import { useMapSuggestions } from "./useMapSuggestions";

export function AddressField({
  trip,
  type,
  choose,
  ...props
}: {
  trip: Trip;
  type: (text: string) => void;
  choose: (place: ChosenPlace) => void;
} & Pick<ComponentProps<typeof SuggestField>, "label" | "value" | "input">) {
  const { type: search, pick, ...suggestions } = useMapSuggestions(trip, choose);
  return (
    <SuggestField
      {...props}
      {...suggestions}
      optional
      field="location"
      credit="Google Maps"
      onType={(text) => {
        type(text);
        search(text);
      }}
      onPick={pick}
    />
  );
}
