export type Category = "activity" | "food" | "transport" | "hotel";

export interface Item {
  id: string;
  title: string;
  category: Category;
  /** Destination-local planning day. Null means the item is an idea. */
  date: string | null;
  /** Wall-clock time; hours 24–47 belong to the following morning. */
  time: string | null;
  endTime: string | null;
  /** Exclusive checkout date for a scheduled hotel stay. */
  endDate: string | null;
  location: string;
  notes: string;
  url: string;
  booked: boolean;
  options?: { id: string; title: string }[];
  primaryOptionId?: string | null;
}

export interface Trip {
  id: string;
  title: string;
  destination: string;
  startDate: string;
  endDate: string;
  timeZone: string;
  items: Item[];
}

export const TRIPS_STORAGE_KEY = "itinit.trips.v1";
const DAY_MS = 86_400_000;
const categories: Category[] = ["activity", "food", "transport", "hotel"];

export function newId(): string {
  return crypto.randomUUID();
}

// UTC arithmetic keeps a calendar day independent of DST and the viewer's zone.
function calendarDay(date: string): Date {
  return new Date(date + "T00:00:00.000Z");
}

export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const day = calendarDay(value);
  return (
    Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === value
  );
}

export function addDays(date: string, count: number): string {
  const day = calendarDay(date);
  day.setUTCDate(day.getUTCDate() + count);
  return day.toISOString().slice(0, 10);
}

export function daysBetween(start: string, end: string): number {
  return (calendarDay(end).getTime() - calendarDay(start).getTime()) / DAY_MS;
}

export function tripDays(trip: Pick<Trip, "startDate" | "endDate">): string[] {
  const length = daysBetween(trip.startDate, trip.endDate) + 1;
  return Array.from({ length }, (_, index) => addDays(trip.startDate, index));
}

export function formatDate(
  date: string,
  options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" },
): string {
  return calendarDay(date).toLocaleDateString("en-US", {
    ...options,
    timeZone: "UTC",
  });
}

export function timeMinutes(time: string): number {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}

export function itemTitle(item: Item): string {
  const primary = item.options?.find(
    (option) => option.id === item.primaryOptionId,
  );
  return primary?.title.trim() || item.title;
}

export function formatTime(time: string): string {
  const minutes = timeMinutes(time);
  const hour = Math.floor(minutes / 60) % 24;
  return (
    (hour % 12 || 12) +
    ":" +
    String(minutes % 60).padStart(2, "0") +
    (hour < 12 ? " AM" : " PM")
  );
}

export function occupiesNight(item: Item, date: string): boolean {
  return (
    item.category === "hotel" &&
    item.date !== null &&
    item.date <= date &&
    date < (item.endDate || addDays(item.date, 1))
  );
}

export function moveItemToDate(item: Item, date: string | null): Item {
  if (!date)
    return { ...item, date: null, time: null, endTime: null, endDate: null };
  if (item.category !== "hotel") return { ...item, date };
  const nights =
    item.date && item.endDate ? daysBetween(item.date, item.endDate) : 1;
  return { ...item, date, endDate: addDays(date, Math.max(1, nights)) };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function validTime(value: unknown): boolean {
  return (
    value === null ||
    (typeof value === "string" && /^(?:[0-3]\d|4[0-7]):[0-5]\d$/.test(value))
  );
}

function validOptions(value: Record<string, unknown>): boolean {
  const options = value.options;
  if (options === undefined) return value.primaryOptionId == null;
  if (
    !Array.isArray(options) ||
    !options.every(
      (option) =>
        record(option) &&
        typeof option.id === "string" &&
        typeof option.title === "string",
    )
  )
    return false;
  const ids = new Set(options.map((option) => option.id));
  return (
    ids.size === options.length &&
    (value.primaryOptionId == null || ids.has(value.primaryOptionId))
  );
}

function isItem(value: unknown): value is Item {
  return (
    record(value) &&
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    categories.includes(value.category as Category) &&
    (value.date === null || isCalendarDate(value.date)) &&
    (value.endDate === null || isCalendarDate(value.endDate)) &&
    validTime(value.time) &&
    validTime(value.endTime) &&
    typeof value.location === "string" &&
    typeof value.notes === "string" &&
    typeof value.url === "string" &&
    typeof value.booked === "boolean" &&
    validOptions(value)
  );
}

export function isTrip(value: unknown): value is Trip {
  return (
    record(value) &&
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    typeof value.destination === "string" &&
    typeof value.timeZone === "string" &&
    isCalendarDate(value.startDate) &&
    isCalendarDate(value.endDate) &&
    value.startDate <= value.endDate &&
    Array.isArray(value.items) &&
    value.items.every(isItem)
  );
}
