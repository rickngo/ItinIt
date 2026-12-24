import type { AgendaItem } from "@/lib/model";
import { categoryColor, colorStyle } from "../ui/CategoryColors";
import { lookOf } from "../ui/items";
import type { AgendaState } from "./useAgenda";

/** The color of a plan, from its category. Quick items are gray. */
export function itemColor({ colors }: Pick<AgendaState, "colors">, item: AgendaItem) {
  return colorStyle(categoryColor(lookOf(item), colors));
}
