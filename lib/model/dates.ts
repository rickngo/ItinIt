const DAY_MS = 86_400_000;

function calendarDay(date: string): Date {
  return new Date(date + "T00:00:00.000Z");
}

export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = calendarDay(value);
  return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === value;
}

export function addDays(date: string, count: number): string {
  const day = calendarDay(date);
  day.setUTCDate(day.getUTCDate() + count);
  return day.toISOString().slice(0, 10);
}

export function daysBetween(start: string, end: string): number {
  return (calendarDay(end).getTime() - calendarDay(start).getTime()) / DAY_MS;
}

export function tripDays(trip: { startDate: string; endDate: string }): string[] {
  const length = daysBetween(trip.startDate, trip.endDate) + 1;
  return Array.from({ length }, (_, index) => addDays(trip.startDate, index));
}

// Building a formatter costs far more than using one, and every card shows a date.
const dateFormats = new Map<string, Intl.DateTimeFormat>();
export function formatDate(
  date: string,
  options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" },
): string {
  const key = JSON.stringify(options);
  let format = dateFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" });
    dateFormats.set(key, format);
  }
  return format.format(calendarDay(date));
}

export function timeMinutes(time: string): number {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  return hour * 60 + minute;
}

export function formatTime(time: string): string {
  const minutes = timeMinutes(time);
  const hour = Math.floor(minutes / 60) % 24;
  return (hour % 12 || 12) + ":" + String(minutes % 60).padStart(2, "0") + (hour < 12 ? " AM" : " PM");
}

export function minuteTime(minutes: number) {
  return [Math.floor(minutes / 60), minutes % 60].map((value) => String(value).padStart(2, "0")).join(":");
}

export function clockLabel(minutes: number) {
  const time = formatTime(minuteTime(minutes));
  const dayOffset = Math.floor(minutes / 1440);
  return dayOffset > 0 ? time + " +" + dayOffset : time;
}

export function rangeLabel(start: number, end: number) {
  const first = clockLabel(start);
  const last = clockLabel(end);
  return end < 1440 && first.slice(-2) === last.slice(-2)
    ? first.slice(0, -3) + "–" + last
    : first + "–" + last;
}

export const hoursLabel = (start: string, end: string) => rangeLabel(timeMinutes(start), timeMinutes(end));
