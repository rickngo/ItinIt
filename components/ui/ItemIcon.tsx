import { createElement } from "react";
import { itemIcon } from "./itemIcons";
import type { Look } from "./items";

/** The icon of an activity, by its kind or its more specific subcategory. */
export function ItemIcon({ kind, subcategory, size }: { kind: Look; subcategory?: string; size: number }) {
  return createElement(itemIcon(kind, subcategory), { size, "aria-hidden": true });
}
