import {
  addDays,
  DEFAULT_VISIT_DURATION,
  newId,
  timeMinutes,
  type Category,
  type ItemDraft,
} from "@/lib/model";

export const categoryNames: Record<Category, string> = {
  activity: "Activity",
  food: "Food & drink",
  hotel: "Stay",
  transport: "Transport",
};

/** How an entry looks: like its category, or gray for a quick item. */
export type Look = Category | "quick";
export const lookOf = (item: { category: Category; itineraryOnly?: true }): Look =>
  item.itineraryOnly ? "quick" : item.category;
export const lookName = (look: Look) => (look === "quick" ? "Quick item" : categoryNames[look]);

/** The words for an activity's icon. */
export const iconLabel = (look: Look, subcategory?: string) => subcategory || lookName(look);

export function timeString(minutes: number): string {
  return String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");
}

export function defaultEnd(start: string): string {
  return timeString(Math.min(timeMinutes(start) + DEFAULT_VISIT_DURATION, 2879));
}

export function blankItem(date: string | null, time: string | null, category: Category): ItemDraft {
  return {
    id: newId(),
    title: "",
    category,
    date,
    time,
    endTime: time ? defaultEnd(time) : null,
    endDate: category === "hotel" && date ? addDays(date, 1) : null,
    location: "",
    notes: "",
    url: "",
    booked: false,
  };
}
