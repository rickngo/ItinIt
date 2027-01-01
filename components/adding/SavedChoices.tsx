"use client";

import type { ActivityId } from "@/lib/model";
import { use } from "react";
import { CalendarDays } from "lucide-react";
import { categoryColor, colorStyle, TripPalette } from "../ui/marks/CategoryColors";
import { ItemIcon } from "../ui/marks/ItemIcon";
import type { ChoiceGroup } from "./savedChoices";

export function SavedChoices({
  groups,
  noun,
  planned,
  choose,
}: {
  groups: ChoiceGroup[];
  noun: string;
  planned: Set<string>;
  choose: (id: ActivityId) => void;
}) {
  const colors = use(TripPalette);
  return (
    <div className="add-choices">
      {groups.length === 0 && <p>{"No matching " + noun + "."}</p>}
      {groups.map((group) => (
        <section key={group.name} aria-label={group.name}>
          <h2>{group.name}</h2>
          {group.activities.map((a) => (
            <button key={a.id} type="button" className="add-choice" onClick={() => choose(a.id)}>
              <span
                className="category-icon library-swatch"
                style={colorStyle(categoryColor(a.kind, colors))}
              >
                <ItemIcon kind={a.kind} subcategory={a.subcategory} size={16} />
              </span>
              <span>{a.name}</span>
              {planned.has(a.id) && (
                <CalendarDays size={14} role="img" aria-label="Planned" data-hint="Planned" />
              )}
            </button>
          ))}
        </section>
      ))}
    </div>
  );
}
