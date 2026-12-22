import { useEffect, useState } from "react";
import { designColors, type Palette } from "../ui/CategoryColors";
import type { Design } from "./Appearance";

/** The category colors of the theme, with the ones this traveler changed for this trip. */
export function useTripColors(colorKey: string, design: Design) {
  const [palette, setPalette] = useState<{
    key: string;
    colors: Palette;
  } | null>(null);
  const personalColors = palette?.key === colorKey ? palette.colors : {};
  const baseColors = designColors[design];
  const colors: Palette = { ...baseColors, ...personalColors };
  useEffect(() => {
    try {
      const value = JSON.parse(localStorage.getItem(colorKey) || "{}");
      const colors = Object.fromEntries(
        Object.entries(value).filter(
          ([, color]) => typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color),
        ),
      ) as Palette;
      setPalette({ key: colorKey, colors });
    } catch {
      setPalette(null);
    }
  }, [colorKey]);

  function saveColors(colors: Palette) {
    localStorage.setItem(colorKey, JSON.stringify(colors));
    setPalette({ key: colorKey, colors });
  }
  return { colors, personalColors, baseColors, saveColors };
}
