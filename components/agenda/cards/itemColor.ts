import type { AgendaItem } from "@/lib/model";
import { categoryColor, colorStyle } from "../../ui/marks/CategoryColors";
import { lookOf } from "../../ui/items";
import type { AgendaState } from "../useAgenda";

export function itemColor({ colors }: Pick<AgendaState, "colors">, item: AgendaItem) {
  return colorStyle(categoryColor(lookOf(item), colors));
}
