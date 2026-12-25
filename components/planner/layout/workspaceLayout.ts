export const railWidth = 72;
export const timeGutter = 58;
export const phoneQuery = "(max-width: 600px), (hover: none) and (max-height: 500px)";
export const onPhone = () => window.matchMedia(phoneQuery).matches;
export const libraryWidth = (width: number) => (width >= 1320 ? 241 : width <= 850 ? 214 : 224);

const autoDay = 180;

export function readableDays(width: number) {
  return Math.max(1, Math.floor((width - timeGutter) / autoDay));
}

export function navigation(width: number, phone: boolean) {
  if (phone) return "compact";
  return width < 1200 ? "tabs" : "rail";
}
