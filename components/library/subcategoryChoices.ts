import { type Category, sameName, subcategoryNames, type Trip } from "@/lib/model";
import { subcategories } from "../ui/marks/itemIcons";

/** The usual ones first, then those that travelers added, which last as long as something uses them. */
export function subcategoryChoices(trip: Pick<Trip, "activities">, category: Category, ...also: string[]) {
  const choices = [...subcategories[category]];
  for (const name of [...subcategoryNames(trip, category), ...also])
    if (name && !choices.some((choice) => sameName(choice, name))) choices.push(name);
  return choices;
}

export const GENERAL = "General";

/** What somebody typed, or the choice that already has this name. */
export function typedSubcategory(typed: string, choices: string[]) {
  if (sameName(typed, GENERAL)) return "";
  return choices.find((choice) => sameName(choice, typed)) ?? typed.trim();
}
