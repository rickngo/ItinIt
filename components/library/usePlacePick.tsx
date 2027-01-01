"use client";

import { useState } from "react";
import type { SavedActivity } from "@/lib/model";
import { FieldProblem } from "../ui/windows/EditWindow";
import { SuggestField } from "../ui/fields/SuggestField";
import { sure } from "@/lib/sure";

export function usePlacePick(
  free: SavedActivity[],
  { label, placeholder, missing }: { label: string; placeholder: string; missing: string },
) {
  const [name, setName] = useState("");
  const [picked, pick] = useState<string>();
  const query = picked ? "" : name.trim().toLowerCase();
  return {
    dirty: !!name,
    field: (
      <SuggestField
        label={label}
        field="place"
        dropdown
        input={{ placeholder }}
        value={name}
        options={free
          .filter((place) => place.name.toLowerCase().includes(query))
          .map((place) => ({ id: place.id, text: place.name }))}
        onType={(value) => {
          pick(undefined);
          setName(value);
        }}
        onPick={(id) => {
          pick(id);
          setName(sure(free.find((place) => place.id === id)).name);
        }}
      />
    ),
    read(): { saved?: SavedActivity; name: string } {
      const words = name.trim();
      if (!words) throw new FieldProblem("place", missing);
      const same = free.filter((place) => place.name.toLowerCase() === words.toLowerCase());
      const saved = free.find((place) => place.id === picked) ?? (same.length === 1 ? same[0] : undefined);
      return { saved, name: words };
    },
  };
}
