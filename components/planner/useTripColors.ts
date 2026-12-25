import { useMemo } from "react";
import { designColors, type Palette } from "../ui/marks/CategoryColors";
import { useStored } from "../ui/hooks/useStored";
import type { Design } from "@/lib/accountSettings";

function readColors(value: string | null): Palette {
  try {
    return Object.fromEntries(
      Object.entries(JSON.parse(value ?? "{}")).filter(
        ([, color]) => typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color),
      ),
    ) as Palette;
  } catch {
    return {};
  }
}

export function useTripColors(colorKey: string, design: Design) {
  const stored = useStored(colorKey);
  const personalColors = useMemo(() => readColors(stored.value), [stored.value]);
  const baseColors = designColors[design];
  const colors: Palette = { ...baseColors, ...personalColors };

  function saveColors(colors: Palette) {
    if (!stored.save(JSON.stringify(colors))) throw Error("The colors were not saved.");
  }
  return { colors, personalColors, baseColors, saveColors };
}
