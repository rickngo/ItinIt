// CSS pixels shared by the private workspace and its agenda.
export const railWidth = 64;
export const timeGutter = 58;
export const libraryWidth = (width: number) => width >= 1320 ? 241 : width <= 850 ? 214 : 224;

export function readableDays(width: number, density = "Auto") {
  const auto = density === "Auto";
  const capacity = Math.floor((width - timeGutter) / (auto ? 176 : 138));
  return Math.max(1, Math.min(auto ? 5 : Number(density), capacity));
}

export function navigation(width: number, density: string, editor: number) {
  if (width <= 730) return "compact";
  // Budget for both sidebar states so toggling it never moves navigation.
  const costsDay = (space: number) =>
    readableDays(space, density) > readableDays(space - railWidth, density);
  const available = width - editor;
  return width <= 850 || costsDay(available - libraryWidth(width)) || costsDay(available)
    ? "tabs" : "rail";
}
