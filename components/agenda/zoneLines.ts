import {
  type CalendarDay,
  clockChanges,
  dayAt,
  localEndpoint,
  timeMinutes,
  type TravelClock,
  zoneBefore,
} from "@/lib/model";
import { zoneName } from "@/lib/timeZones";
import { endsLeg, eveningBefore, type Span } from "./agendaLayout";

export type ZoneLine = { name: string; day: string; minute: number; leg?: string };

export function zoneLines(clock: TravelClock, days: CalendarDay[] = [], cut = 0): ZoneLine[] {
  return clockChanges(clock)
    .filter((change) => zoneBefore(clock, change) !== change.zone)
    .map((change) => {
      const { date, time } = localEndpoint(change);
      const leg = change.timed && !change.departs ? change.leg : undefined;
      const { day, shift } = dayAt(days, date, change.instant);
      const minute = timeMinutes(time) + shift;
      if (!leg && cut > 0 && minute > 0 && minute < cut) {
        const prev = eveningBefore(days, day);
        if (prev) return { name: zoneName(change.zone), day: prev, minute: minute + 1440, leg };
      }
      return { name: zoneName(change.zone), day, minute, leg };
    });
}

export function withNewZone(span: Span, lines: ZoneLine[]): Span {
  const line = lines.find((l) => l.leg === span.item.id);
  return line && endsLeg(span) ? { ...span, newZone: line.name } : span;
}
