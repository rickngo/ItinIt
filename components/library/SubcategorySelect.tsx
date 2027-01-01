import { type ComponentProps, useState } from "react";
import type { Category, Trip } from "@/lib/model";
import { ADD_OWN, OwnSubcategory } from "./OwnSubcategory";
import { GENERAL, subcategoryChoices, typedSubcategory } from "./subcategoryChoices";

type Choice = { kind: "keep" } | { kind: "own" } | { kind: "named"; name: string };
const keepIt: Choice = { kind: "keep" };
const addOwn: Choice = { kind: "own" };
const named = (name: string): Choice => ({ kind: "named", name });
const written = (choice: Choice) => JSON.stringify(choice);
const read = (value: string) => JSON.parse(value) as Choice;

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
      value={written(chosen === undefined ? keepIt : named(chosen))}
      onChange={({ target: { value } }) => {
        const choice = read(value);
        if (choice.kind === "own") {
          setBefore(chosen);
          setStep("naming");
        } else change(choice.kind === "named" ? choice.name : undefined);
      }}
    >
      {keep && <option value={written(keepIt)}>{keep}</option>}
      <option value={written(named(""))}>{GENERAL}</option>
      {choices.map((name) => (
        <option key={name} value={written(named(name))}>
          {name}
        </option>
      ))}
      {category && <option value={written(addOwn)}>{ADD_OWN}…</option>}
    </select>
  );
}
