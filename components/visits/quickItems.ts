import { type VisitId, type ItemDraft, sameName } from "@/lib/model";
import { blankItem } from "../ui/items";

export const usualQuickItems = [
  { name: "Break", minutes: 30 },
  { name: "Check in", minutes: 15 },
  { name: "Check out", minutes: 15 },
  { name: "Freshen up", minutes: 30 },
];

export const named = (item: ItemDraft, title: string): ItemDraft => ({
  ...item,
  title,
  suggestedDuration: usualQuickItems.find(({ name }) => sameName(name, title))?.minutes,
});

export const quickItem = (day: string, time?: string, name = "", parentId?: VisitId): ItemDraft =>
  named({ ...blankItem(day, time ?? null, "activity"), endTime: null, itineraryOnly: true, parentId }, name);
