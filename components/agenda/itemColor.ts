import type { AgendaItem } from "@/lib/model";
import { categoryColor, colorStyle } from "../ui/CategoryColors";
import type { AgendaState } from "./useAgenda";

/** The color of a plan, from its category. */
export function itemColor({ colors }: Pick<AgendaState, "colors">, item: AgendaItem) {
  return colorStyle(categoryColor(item.category, colors));
}
