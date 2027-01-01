import {
  type AnyId,
  addDays,
  DEFAULT_VISIT_DURATION,
  newId,
  timeMinutes,
  type Category,
  type ItemDraft,
  dateOf,
  zoneOf,
} from "@/lib/model";

export const categoryNames: Record<Category, string> = {
  activity: "Activity",
  food: "Food & drink",
  stay: "Stay",
  transport: "Transport",
};

export type Look = Category | "quick";
export const lookOf = (item: { category: Category; itineraryOnly?: true }): Look =>
  item.itineraryOnly ? "quick" : item.category;
export const lookName = (look: Look) => (look === "quick" ? "Quick item" : categoryNames[look]);

export const iconLabel = (look: Look, subcategory?: string) => subcategory || lookName(look);

export function timeString(minutes: number): string {
  return String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");
}

export function defaultEnd(start: string): string {
  return timeString(Math.min(timeMinutes(start) + DEFAULT_VISIT_DURATION, 2879));
}

export function blankItem(
  day: string | null,
  time: string | null,
  category: Category,
): ItemDraft & { id: AnyId } {
  const date = day && dateOf(day);
  return {
    id: newId(),
    title: "",
    category,
    date,
    agendaZone: day ? zoneOf(day) : undefined,
    time,
    endTime: time ? defaultEnd(time) : null,
    endDate: category === "stay" && date ? addDays(date, 1) : null,
    location: "",
    notes: "",
    url: "",
    booked: false,
  };
}
