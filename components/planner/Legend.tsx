"use client";

import type { Trip } from "@/lib/model";
import type { Palette } from "../ui/CategoryColors";
import { categoryNames } from "../ui/items";

/** What each category color stands for. */
export function CategoryKey({ trip, colors }: { trip: Trip; colors: Palette }) {
  return (
    <ul className="legend-categories" aria-label="Category key">
      {Object.entries(categoryNames).map(([id, name]) => (
        <li key={id}>
          <i aria-hidden="true" style={{ background: colors[id] }} />
          {name}
        </li>
      ))}
      {trip.categories
        .filter((category) => colors[category.id])
        .map(({ id, name }) => (
          <li key={id}>
            <i aria-hidden="true" style={{ background: colors[id] }} />
            {name}
          </li>
        ))}
    </ul>
  );
}
