"use client";

import { use, useId } from "react";
import type { Category } from "@/lib/model";
import { categoryNames } from "../ui/items";
import { categoryColor, colorStyle, TripPalette } from "../ui/marks/CategoryColors";
import { ItemIcon } from "../ui/marks/ItemIcon";
import { subcategories } from "../ui/marks/itemIcons";

export type ActivityType = { category: Category; subcategory: string };

export function TypePicker({
  among,
  chosen,
  pick,
}: {
  among: Category[];
  chosen?: ActivityType;
  pick: (type: ActivityType) => void;
}) {
  const colors = use(TripPalette);
  const id = useId();
  return among.map((category) => (
    <div key={category} className="type-group" role="group" aria-labelledby={id + category}>
      <h4 id={id + category}>{categoryNames[category]}</h4>
      {["", ...subcategories[category]].map((subcategory) => {
        const pressed = chosen?.category === category && chosen.subcategory === subcategory;
        return (
          <button
            key={subcategory}
            type="button"
            aria-pressed={pressed}
            data-autofocus={pressed || undefined}
            onClick={() => pick({ category, subcategory })}
          >
            <span
              className="category-icon library-swatch"
              style={colorStyle(categoryColor(category, colors))}
            >
              <ItemIcon kind={category} subcategory={subcategory} size={16} />
            </span>
            {subcategory || "General"}
          </button>
        );
      })}
    </div>
  ));
}
