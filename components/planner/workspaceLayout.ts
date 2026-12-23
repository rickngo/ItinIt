// CSS pixels shared by the private workspace and its agenda.
export const railWidth = 72;
export const timeGutter = 58;
/** Up to this window width the page uses the phone layout. Matches the media queries. */
export const compactWidth = 600;
export const libraryWidth = (width: number) => (width >= 1320 ? 241 : width <= 850 ? 214 : 224);

/** Auto keeps days close to one width and changes how many are in view. */
const autoDay = 180;

export function readableDays(width: number) {
  return Math.max(1, Math.floor((width - timeGutter) / autoDay));
}

// Depends on the window alone, so opening a panel or changing the visible days
// never moves navigation.
export function navigation(width: number) {
  if (width <= compactWidth) return "compact";
  return width < 1200 ? "tabs" : "rail";
}
