import { type Category, sameName, subcategoryNames, type Trip } from "@/lib/model";
import { subcategories } from "../ui/marks/itemIcons";

export function subcategoryChoices(trip: Pick<Trip, "activities">, category: Category, ...also: string[]) {
  const choices = [...subcategories[category]];
  for (const name of [...subcategoryNames(trip, category), ...also])
    if (name && !choices.some((choice) => sameName(choice, name))) choices.push(name);
  return choices;
}

export const GENERAL = "General";

export function typedSubcategory(typed: string, choices: string[]) {
  if (sameName(typed, GENERAL)) return "";
  return choices.find((choice) => sameName(choice, typed)) ?? typed.trim();
}
