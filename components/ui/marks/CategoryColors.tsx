"use client";
import { createContext, type CSSProperties, useState } from "react";
import type { Category } from "@/lib/model";
import { Dialog } from "../windows/Dialog";
import { categoryNames, type Look } from "../items";

export type Palette = Record<string, string>;
export const TripPalette = createContext<Palette>({});
const defaults: Record<Category, string> = {
  activity: "#76a081",
  food: "#ce9b61",
  stay: "#a28abb",
  transport: "#7d9eb9",
};

export const designColors = {
  daybreak: { activity: "#51a985", food: "#dc995c", transport: "#6193cf", stay: "#a58abe" },
  explorer: { activity: "#36ad89", food: "#f6a447", transport: "#629bf0", stay: "#a383da" },
  rosewood: { activity: "#ab8da8", food: "#dc926d", transport: "#729fbb", stay: "#889379" },
  // Told apart in lightness as well as hue, for people who are color-blind.
  calm: { activity: "#1f9c7c", food: "#f08a00", transport: "#1558c8", stay: "#8a3a78" },
};

export function categoryColor(kind: Look, colors: Palette): string {
  return kind === "quick" ? "var(--muted)" : colors[kind] || defaults[kind];
}

export function colorStyle(color: string): CSSProperties {
  return {
    "--ag-accent": color,
    "--ag-tint": `color-mix(in srgb, ${color} var(--tint-strength, 12%), var(--paper))`,
    "--ag-outline": `color-mix(in srgb, ${color} var(--outline-strength, 42%), var(--paper))`,
    "--ag-icon": `color-mix(in srgb, ${color} 60%, var(--ink))`,
    "--ag-detail": `color-mix(in srgb, ${color} var(--detail-strength, 30%), var(--ink))`,
  } as CSSProperties;
}

export function ColorEditor({
  colors,
  baseColors,
  onSave,
  onClose,
}: {
  colors: Palette;
  baseColors: Record<Category, string>;
  onSave: (colors: Palette) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(colors);
  const [error, setError] = useState("");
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
        <p>Only you see these colors.</p>
        {(Object.entries(categoryNames) as [Category, string][]).map(([id, name]) => (
          <label key={id}>
            {name}
            <input
              type="color"
              value={draft[id] || baseColors[id]}
              onChange={(e) => setDraft({ ...draft, [id]: e.target.value })}
            />
          </label>
        ))}
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" className="activity-link footer-leading" onClick={() => setDraft({})}>
            Reset colors
          </button>
          <button type="button" className="outline-new" onClick={onClose}>
            Cancel
          </button>
          <button className="primary">Save colors</button>
        </footer>
      </form>
    </Dialog>
  );
}
