// CSS pixels shared by the private workspace and its agenda.
export const railWidth = 72;
export const timeGutter = 58;
/**
 * A phone is a narrow window, or a touch screen with little height, which is a phone on its side.
 * Matches the media queries in the styles.
 */
export const phoneQuery = "(max-width: 600px), (hover: none) and (max-height: 500px)";
export const onPhone = () => window.matchMedia(phoneQuery).matches;
export const libraryWidth = (width: number) => (width >= 1320 ? 241 : width <= 850 ? 214 : 224);

/** Auto keeps days close to one width and changes how many are in view. */
const autoDay = 180;

export function readableDays(width: number) {
  return Math.max(1, Math.floor((width - timeGutter) / autoDay));
}

// Depends on the window alone, so opening a panel or changing the visible days
// never moves navigation.
export function navigation(width: number, phone: boolean) {
  if (phone) return "compact";
  return width < 1200 ? "tabs" : "rail";
}
