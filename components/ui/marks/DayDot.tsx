import type { CSSProperties } from "react";

export function DayDot({ colors, day }: { colors?: Map<string, string>; day: string }) {
  const color = colors?.get(day);
  return color && <span className="day-dot" style={{ "--pin": color } as CSSProperties} />;
}
