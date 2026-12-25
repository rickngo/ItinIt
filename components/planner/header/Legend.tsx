"use client";

import type { Palette } from "../../ui/marks/CategoryColors";
import { categoryNames } from "../../ui/items";

export function CategoryKey({ colors }: { colors: Palette }) {
  return (
    <ul className="legend-categories" aria-label="Category key">
      {Object.entries(categoryNames).map(([id, name]) => (
        <li key={id}>
          <i aria-hidden="true" style={{ background: colors[id] }} />
          {name}
        </li>
      ))}
    </ul>
  );
}
