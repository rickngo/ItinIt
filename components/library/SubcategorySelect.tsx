import { type ComponentProps, useState } from "react";
import type { Category, Trip } from "@/lib/model";
import { ADD_OWN, OwnSubcategory } from "./OwnSubcategory";
import { GENERAL, subcategoryChoices, typedSubcategory } from "./subcategoryChoices";

// No name starts with a space.
const KEEP = " keep";
const OWN = " own";

export function SubcategorySelect({
  trip,
  category,
  chosen,
  keep,
  live = false,
  change,
  ...select
}: {
  trip: Trip;
  category?: Category;
  chosen?: string;
  keep?: string;
  /** Tells the form about every key, so that its button is ready while somebody types. */
  live?: boolean;
  change: (subcategory?: string) => void;
} & Omit<ComponentProps<"select">, "value" | "onChange" | "children">) {
  const [step, setStep] = useState<"naming" | "named">();
  const [before, setBefore] = useState(chosen);
  const choices = category
    ? subcategoryChoices(trip, category, (step === "naming" ? before : chosen) ?? "")
    : [];
  if (step === "naming")
    return (
      <OwnSubcategory
        id={select.id}
        aria-label={select["aria-label"]}
        done={(typed, byKey) => {
          setStep(byKey ? "named" : undefined);
          if (typed) change(typedSubcategory(typed, choices));
          else if (live) change(before);
        }}
        typing={
          live ? (typed) => change(typed.trim() ? typedSubcategory(typed, choices) : before) : undefined
        }
      />
    );
  return (
    <select
      {...select}
      autoFocus={step === "named"}
      value={chosen ?? KEEP}
      onChange={({ target: { value } }) => {
        if (value === OWN) {
          setBefore(chosen);
          setStep("naming");
        } else change(value === KEEP ? undefined : value);
      }}
    >
      {keep && <option value={KEEP}>{keep}</option>}
      <option value="">{GENERAL}</option>
      {choices.map((name) => (
        <option key={name}>{name}</option>
      ))}
      {category && <option value={OWN}>{ADD_OWN}…</option>}
    </select>
  );
}
