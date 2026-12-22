// CSS pixels shared by the private workspace and its agenda.
export const railWidth = 72;
export const timeGutter = 58;
export const libraryWidth = (width: number) => width >= 1320 ? 241 : width <= 850 ? 214 : 224;

export function readableDays(width: number, density = "Auto") {
  const auto = density === "Auto";
  const capacity = Math.floor((width - timeGutter) / (auto ? 176 : 138));
  return Math.max(1, Math.min(auto ? 5 : Number(density), capacity));
}

// Depends on the window alone, so opening a panel or changing the visible days
// never moves navigation.
export function navigation(width: number) {
  if (width <= 730) return "compact";
  // Budget for both sidebar states.
  const costsDay = (space: number) =>
    readableDays(space) > readableDays(space - railWidth);
  return width <= 850 || costsDay(width - libraryWidth(width)) || costsDay(width)
    ? "tabs" : "rail";
}
