export const phoneQuery = "(max-width: 600px), (hover: none) and (max-height: 500px)";
export const onPhone = () => window.matchMedia(phoneQuery).matches;
export const libraryWidth = (width: number) => (width >= 1320 ? 241 : width <= 850 ? 214 : 224);

const autoDay = 180;

export function readableDays(room: number) {
  return Math.max(1, Math.floor(room / autoDay));
}

export function navigation(width: number, phone: boolean) {
  if (phone) return "compact";
  return width < 1200 ? "tabs" : "rail";
}
