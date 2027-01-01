"use client";

import { type ReactNode, type Ref, use, useState } from "react";
import { Plus } from "lucide-react";
import type { Category, Trip } from "@/lib/model";
import type { ActivityType } from "@/lib/suggestedType";
import { scrollIntoView } from "../ui/hooks/drawn";
import { categoryNames } from "../ui/items";
import { categoryColor, colorStyle, TripPalette } from "../ui/marks/CategoryColors";
import { ItemIcon } from "../ui/marks/ItemIcon";
import { ADD_OWN, OwnSubcategory } from "./OwnSubcategory";
import { GENERAL, subcategoryChoices, typedSubcategory } from "./subcategoryChoices";
import { firstOf } from "@/lib/sure";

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
  ref,
  children,
}: {
  category: Category;
  subcategory?: string;
  pressed: boolean;
  disabled?: boolean;
  pick: () => void;
  ref?: Ref<HTMLButtonElement>;
  children: ReactNode;
}) {
  return (
    <button
      ref={ref}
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

const focus = (button: HTMLButtonElement | null) => button?.focus();

function TypeGroup({
  trip,
  category,
  chosen,
  pick,
  disabled,
  hidden,
}: {
  trip: Trip;
  category: Category;
  chosen?: string;
  pick: (subcategory: string) => void;
  disabled: boolean;
  hidden: boolean;
}) {
  const [added, setAdded] = useState<string[]>([]);
  const [naming, setNaming] = useState(false);
  const [focused, setFocused] = useState<string>();
  const choices = subcategoryChoices(trip, category, ...added, chosen ?? "");
  function named(typed: string, byKey: boolean) {
    const name = typedSubcategory(typed, choices);
    setNaming(false);
    setFocused(!byKey ? undefined : typed ? name : ADD_OWN);
    if (!typed) return;
    setAdded([...added, name]);
    pick(name);
  }
  return (
    <div className="type-group" role="group" aria-label={categoryNames[category]} data-hidden={hidden}>
      {["", ...choices].map((subcategory) => (
        <TypeChip
          key={subcategory}
          ref={subcategory === focused ? focus : subcategory === chosen ? scrollIntoView : undefined}
          category={category}
          subcategory={subcategory}
          pressed={subcategory === chosen}
          disabled={disabled}
          pick={() => pick(subcategory)}
        >
          {subcategory || GENERAL}
        </TypeChip>
      ))}
      {naming ? (
        <OwnSubcategory done={named} />
      ) : (
        <button
          ref={focused === ADD_OWN ? focus : undefined}
          type="button"
          disabled={disabled}
          onClick={() => setNaming(true)}
        >
          <Plus size={16} aria-hidden="true" />
          {ADD_OWN}
        </button>
      )}
    </div>
  );
}

export function TypePicker({
  trip,
  among,
  chosen,
  change,
  pick,
  disabled = false,
}: {
  trip: Trip;
  among: Category[];
  chosen?: ActivityType;
  change?: (type: ActivityType) => void;
  pick: (type: ActivityType) => void;
  disabled?: boolean;
}) {
  const shown = chosen?.category ?? firstOf(among);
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
          <TypeGroup
            key={category}
            trip={trip}
            category={category}
            chosen={chosen?.category === category ? chosen.subcategory : undefined}
            pick={(subcategory) => pick({ category, subcategory })}
            disabled={disabled}
            hidden={category !== shown}
          />
        ))}
      </div>
    </div>
  );
}
