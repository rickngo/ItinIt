"use client";

import { type ReactNode, use } from "react";
import type { Category } from "@/lib/model";
import type { ActivityType } from "@/lib/suggestedType";
import { categoryNames } from "../ui/items";
import { categoryColor, colorStyle, TripPalette } from "../ui/marks/CategoryColors";
import { ItemIcon } from "../ui/marks/ItemIcon";
import { subcategories } from "../ui/marks/itemIcons";

export function TypeIcon({ category, subcategory }: { category: Category; subcategory?: string }) {
  const colors = use(TripPalette);
  return (
    <span className="category-icon library-swatch" style={colorStyle(categoryColor(category, colors))}>
      <ItemIcon kind={category} subcategory={subcategory} size={16} />
    </span>
  );
}

export function TypeChip({
  category,
  subcategory,
  pressed,
  disabled,
  pick,
  children,
}: {
  category: Category;
  subcategory?: string;
  pressed: boolean;
  disabled?: boolean;
  pick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      data-autofocus={pressed || undefined}
      onClick={pick}
    >
      <TypeIcon category={category} subcategory={subcategory} />
      {children}
    </button>
  );
}

export function TypePicker({
  among,
  chosen,
  change,
  pick,
  disabled = false,
}: {
  among: Category[];
  chosen?: ActivityType;
  change?: (type: ActivityType) => void;
  pick: (type: ActivityType) => void;
  disabled?: boolean;
}) {
  const shown = chosen?.category ?? among[0]!;
  return (
    <div className="type-picker">
      {change && (
        <div className="toggle" role="group" aria-label="Category">
          {among.map((category) => (
            <button
              key={category}
              type="button"
              aria-pressed={category === shown}
              onClick={() => category !== shown && change({ category, subcategory: "" })}
            >
              <ItemIcon kind={category} size={16} />
              {categoryNames[category]}
            </button>
          ))}
        </div>
      )}
      <div className="type-groups">
        {among.map((category) => (
          <div
            key={category}
            className="type-group"
            role="group"
            aria-label={categoryNames[category]}
            style={category === shown ? undefined : { visibility: "hidden" }}
          >
            {["", ...subcategories[category]].map((subcategory) => {
              const pressed = chosen?.category === category && chosen.subcategory === subcategory;
              return (
                <TypeChip
                  key={subcategory}
                  category={category}
                  subcategory={subcategory}
                  pressed={pressed}
                  disabled={disabled}
                  pick={() => pick({ category, subcategory })}
                >
                  {subcategory || "General"}
                </TypeChip>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
