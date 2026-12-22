import { createElement } from "react";
import type { Category } from "@/lib/model";
import { itemIcon } from "./itemIcons";

/** The icon of an activity, by its kind or its more specific subcategory. */
export function ItemIcon({
  kind,
  subcategory,
  size,
}: {
  kind: Category;
  subcategory?: string;
  size: number;
}) {
  return createElement(itemIcon(kind, subcategory), { size, "aria-hidden": true });
}
