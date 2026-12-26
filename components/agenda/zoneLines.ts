import { clockChanges, localEndpoint, timeMinutes, type TravelClock, zoneBefore } from "@/lib/model";
import { zoneName } from "@/lib/timeZones";
import { endsLeg, type Span } from "./agendaLayout";

export type ZoneLine = { name: string; day: string; minute: number; leg?: string };

export function zoneLines(clock: TravelClock): ZoneLine[] {
  return clockChanges(clock)
    .filter((change) => zoneBefore(clock, change) !== change.zone)
    .map((change) => {
      const { date, time } = localEndpoint(change);
      const leg = change.timed && !change.departs ? change.leg : undefined;
      return { name: zoneName(change.zone), day: date, minute: timeMinutes(time), leg };
    });
}

export function withNewZone(span: Span, lines: ZoneLine[]): Span {
  const line = lines.find((l) => l.leg === span.item.id);
  return line && endsLeg(span) ? { ...span, newZone: line.name } : span;
}
