"use client";
import { useState, type CSSProperties } from "react";
import { categoryNames, Dialog } from "./Forms";
import type { Category, Trip } from "@/lib/model";

export type Palette = Record<string, string>;
export const defaults: Record<Category, string> = {
  activity: "#76a081",
  food: "#ce9b61",
  hotel: "#a28abb",
  transport: "#7d9eb9",
};

export const designColors = {
  daybreak: { activity: "#51a985", food: "#dc995c", transport: "#6193cf", hotel: "#a58abe" },
  explorer: { activity: "#36ad89", food: "#f6a447", transport: "#629bf0", hotel: "#a383da" },
  rosewood: { activity: "#ab8da8", food: "#dc926d", transport: "#729fbb", hotel: "#889379" },
};

export function categoryColor(
  kind: Category,
  categoryIds: string[],
  colors: Palette,
) {
  const custom = categoryIds.find((id) => colors[id]);
  return custom ? colors[custom] : colors[kind] || defaults[kind];
}

export function colorStyle(color: string): CSSProperties {
  return {
    "--ag-accent": color,
    "--ag-tint": `color-mix(in srgb, ${color} var(--tint-strength, 12%), var(--paper))`,
    "--ag-outline": `color-mix(in srgb, ${color} 42%, var(--paper))`,
    "--ag-detail": `color-mix(in srgb, ${color} 30%, var(--ink))`,
  } as CSSProperties;
}

export function ColorEditor({
  trip,
  colors,
  baseColors,
  onSave,
  onClose,
}: {
  trip: Trip;
  colors: Palette;
  baseColors: Record<Category, string>;
  onSave: (colors: Palette) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(colors);
  const [error, setError] = useState("");
  const categories = [
    ...Object.entries(categoryNames),
    ...trip.categories.map((c) => [c.id, c.name]),
  ];
  return (
    <Dialog title="Category colors" onClose={onClose}>
      <form
        className="form palette-form"
        onSubmit={(e) => {
          e.preventDefault();
          try {
            onSave(draft);
            onClose();
          } catch {
            setError("Couldn’t save colors on this device.");
          }
        }}
      >
        <p>
          Only you see these colors.
        </p>
        {categories.map(([id, name]) => (
          <label key={id}>
            {name}
            <input
              type="color"
              value={draft[id] || baseColors[id as Category] || baseColors.activity}
              onChange={(e) => setDraft({ ...draft, [id]: e.target.value })}
            />
          </label>
        ))}
        {error && <p role="alert">{error}</p>}
        <footer>
          <button
            type="button"
            className="activity-link footer-leading"
            onClick={() => setDraft({})}
          >
            Reset colors
          </button>
          <button type="button" className="outline-new" onClick={onClose}>Cancel</button>
          <button className="primary">Save colors</button>
        </footer>
      </form>
    </Dialog>
  );
}
