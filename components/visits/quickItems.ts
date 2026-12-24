import type { ItemDraft } from "@/lib/model";
import { blankItem } from "../ui/items";

/** Quick items that most trips have, with how many minutes they usually take. */
export const usualQuickItems = [
  { name: "Break", minutes: 30 },
  { name: "Check in", minutes: 15 },
  { name: "Check out", minutes: 15 },
  { name: "Freshen up", minutes: 30 },
];

/** The quick item under this name, which lasts as long as one like it usually does. */
export const named = (item: ItemDraft, title: string): ItemDraft => ({
  ...item,
  title,
  suggestedDuration: usualQuickItems.find(({ name }) => name.toLowerCase() === title.trim().toLowerCase())
    ?.minutes,
});

export const quickItem = (day: string, time?: string, name = "", parentId?: string): ItemDraft =>
  // Its end follows from its length, until somebody chooses one.
  named({ ...blankItem(day, time ?? null, "activity"), endTime: null, itineraryOnly: true, parentId }, name);
