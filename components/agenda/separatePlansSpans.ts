import {
  type CalendarDay,
  clockFields,
  crossesZones,
  dateOf,
  dayAt,
  daysBetween,
  localEndpoint,
  type SeparatePlans,
  timeMinutes,
  type TravelClock,
  zoneAtInstant,
} from "@/lib/model";
import { firstOf } from "@/lib/sure";
import { eveningBefore, type SeparatePlansSpan } from "./agendaLayout";

export type PlansCalendar = { days: CalendarDay[]; cut: number; clock: TravelClock };

function hoursInZone({ time }: SeparatePlans, days: CalendarDay[], cut: number) {
  const clock = clockFields(time);
  const found = dayAt(days, clock.date, time.start.instant);
  const start = timeMinutes(clock.time);
  const late = cut > 0 && start + found.shift < cut && eveningBefore(days, found.day);
  return {
    date: clock.date,
    start,
    end: timeMinutes(clock.endTime),
    shift: found.shift + (late ? 1440 : 0),
  };
}

function placeOf({ days, cut, clock }: PlansCalendar, instant: string) {
  const { date, time } = localEndpoint({ instant, zone: zoneAtInstant(clock, instant) });
  const { day, shift } = dayAt(days, date, instant);
  const minute = timeMinutes(time) + shift;
  const evening = cut > 0 && minute < cut ? eveningBefore(days, day) : undefined;
  return { day: evening ?? day, minute: evening ? minute + 1440 : minute, ends: date + "T" + time };
}

function placesAcrossZones({ time }: SeparatePlans, calendar: PlansCalendar) {
  const start = placeOf(calendar, time.start.instant);
  const end = placeOf(calendar, time.end.instant);
  const last = start.day === end.day ? Math.max(end.minute, start.minute + 60) : end.minute;
  return { start, end: { ...end, minute: last } };
}

export function separatePlansReach(separatePlans: SeparatePlans, calendar: PlansCalendar) {
  const dayEnd = 1440 + calendar.cut;
  if (crossesZones(separatePlans.time)) {
    const { start, end } = placesAcrossZones(separatePlans, calendar);
    const sameDay = start.day === end.day;
    return {
      start: start.minute,
      end: sameDay ? end.minute : Math.max(dayEnd, start.minute + 60, end.minute),
    };
  }
  const hours = hoursInZone(separatePlans, calendar.days, calendar.cut);
  const start = hours.start + hours.shift;
  const end = hours.end + hours.shift;
  return { start, end: end > dayEnd ? Math.max(dayEnd, start + 60, end % 1440) : end };
}

function spanAcrossZones(
  separatePlans: SeparatePlans,
  day: string,
  until: number,
  calendar: PlansCalendar,
): SeparatePlansSpan[] {
  const { days, cut } = calendar;
  const { start, end } = placesAcrossZones(separatePlans, calendar);
  const order = days.map((shown) => shown.day);
  const orderOf = (place: string) =>
    order.includes(place) || place < firstOf(order) ? order.indexOf(place) : order.length;
  const at = orderOf(day);
  const from = orderOf(start.day);
  const to = orderOf(end.day);
  const [first, last] = [at === from, at === to];
  if (at < from || at > to || (last && !first && end.minute <= cut)) return [];
  const opens = first ? start.minute : cut;
  return [
    {
      separatePlans,
      day,
      offset: 0,
      first,
      last,
      start: opens,
      end: last ? end.minute : cut > 0 ? 1440 + cut : until,
      minimumEnd: opens + 1,
      ends: end.ends,
    },
  ];
}

function endOf({ time }: SeparatePlans) {
  const { date, time: clock } = localEndpoint(time.end);
  return date + "T" + clock;
}

export function separatePlansSpans(
  separatePlans: SeparatePlans[],
  day: string,
  until: number,
  calendar: PlansCalendar,
) {
  const { days, cut } = calendar;
  const dayEnd = 1440 + cut;
  const { since = -Infinity, before = Infinity } = days.find((shown) => shown.day === day) ?? {};
  return separatePlans
    .flatMap((separatePlans): SeparatePlansSpan[] => {
      if (crossesZones(separatePlans.time)) return spanAcrossZones(separatePlans, day, until, calendar);
      const { start: from, end: to } = separatePlans.time;
      if (Date.parse(from.instant) >= before || Date.parse(to.instant) <= since) return [];
      const hours = hoursInZone(separatePlans, days, cut);
      const offset = daysBetween(hours.date, dateOf(day)) * 1440;
      const start = hours.start - offset;
      const end = hours.end - offset;
      const later = offset + hours.shift;
      if (later < 0) return [];
      const first = later === 0;
      if (end <= (first ? 0 : cut) || (start >= dayEnd && !first)) return [];
      const last = end <= dayEnd;
      return [
        {
          separatePlans,
          day,
          offset,
          first,
          last,
          start: first ? Math.max(0, start) : Math.max(cut, start),
          end: last ? end : cut > 0 ? dayEnd : until,
          minimumEnd: Math.max(start + 1, 1),
          ends: endOf(separatePlans),
        },
      ];
    })
    .sort((a, b) => a.start - b.start);
}
