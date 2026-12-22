import type { AgendaItem } from "@/lib/model";
import { categoryColor, colorStyle } from "../ui/CategoryColors";
import type { AgendaState } from "./useAgenda";

/** The color of a plan, from its own categories where it has them. */
export function itemColor({ trip, colors }: Pick<AgendaState, "trip" | "colors">, item: AgendaItem) {
  const source = item.kind === "block" ? undefined : trip.activities.find((a) => a.id === item.activityId);
  return colorStyle(categoryColor(item.category, source?.categoryIds ?? [], colors));
}
