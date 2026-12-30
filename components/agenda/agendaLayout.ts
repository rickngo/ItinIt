import type { CSSProperties } from "react";
import {
  addDays,
  arrivesEarlier,
  type CalendarDay,
  dateOf,
  dayAt,
  instantAt,
  clockFields,
  daysBetween,
  localEndpoint,
  type SeparatePlans,
  timeMinutes,
  type VisitItem,
  clockLabel,
} from "@/lib/model";

type LocalTime = Pick<ReturnType<typeof localEndpoint>, "date" | "time">;
export type MinuteSpan = { start: number; end: number };
export type Span = MinuteSpan & {
  item: VisitItem;
  /** Only when it isn’t the item’s date. */
  day?: string;
  /** The card of a landing ends at the landing, however tall the card has to be. */
  endsFixed?: boolean;
  endpoint?: "departure" | "arrival";
  legSegment?: "first" | "middle" | "last" | "only" | "marker";
  newZone?: string;
};
export type Positioned<T extends MinuteSpan = Span> = T & {
  lane: number;
  lanes: number;
  width: number;
  indent?: number;
  raisedShare?: number;
};
export function duringResize(
  { item, start, end }: Span,
  preview: (Partial<MinuteSpan> & { id: string }) | null,
): MinuteSpan {
  return preview?.id === item.id
    ? { start: preview.start ?? start, end: preview.end ?? end }
    : { start, end };
}

export type RegionLayout = {
  visits: Positioned<Span>[];
  height: number;
  lanes: number;
};
export type SeparatePlansSpan = MinuteSpan & {
  separatePlans: SeparatePlans;
  day: string;
  offset: number;
  last: boolean;
  minimumEnd: number;
};

export function separatePlansSpans(
  separatePlans: SeparatePlans[],
  day: string,
  until: number,
  days: CalendarDay[] = [],
) {
  const { since = -Infinity, before = Infinity } = days.find((shown) => shown.day === day) ?? {};
  return separatePlans
    .flatMap((separatePlans): SeparatePlansSpan[] => {
      const { start: from, end: to } = separatePlans.time;
      if (Date.parse(from.instant) >= before || Date.parse(to.instant) <= since) return [];
      const clock = clockFields(separatePlans.time);
      const offset = daysBetween(clock.date, dateOf(day)) * 1440;
      const start = timeMinutes(clock.time) - offset;
      const end = timeMinutes(clock.endTime) - offset;
      const later = offset + dayAt(days, clock.date, from.instant).shift;
      if (end <= 0 || (start >= 1440 && later !== 0) || later < 0) return [];
      const last = end <= 1440;
      return [
        {
          separatePlans,
          day,
          offset,
          last,
          start: Math.max(0, start),
          end: last ? end : until,
          minimumEnd: Math.max(start + 1, 1),
        },
      ];
    })
    .sort((a, b) => a.start - b.start);
}

export const separatePlansEdge = 26;
export const during = (span: MinuteSpan, period: MinuteSpan) =>
  span.start < period.end && span.end > period.start;

export const isParent = (row: Positioned | Gap): row is Positioned<Span> => "item" in row && !!row.item.holds;
export const isVisit = (row: Positioned | Gap): row is Positioned<Span> => "item" in row && !row.item.holds;

export const dayOfSpan = ({ day, item }: Span) => day ?? item.date;

function visitSpan(item: VisitItem): Span {
  const start = timeMinutes(item.time);
  const end = timeMinutes(item.endTime);
  return {
    item,
    start,
    end: end < start ? end + 1440 : end === start ? start + 60 : end,
  };
}

/** A flight home over the date line has a card where it leaves and one that ends where it lands. */
function bothEnds(item: VisitItem, departure: LocalTime, arrival: LocalTime): Span[] {
  const leaves = timeMinutes(departure.time);
  const lands = timeMinutes(arrival.time);
  return [
    {
      item: { ...item, date: departure.date },
      start: leaves,
      end: leaves + 60,
      legSegment: "first",
      endpoint: "departure",
    },
    {
      item: { ...item, date: arrival.date },
      start: Math.max(0, lands - 60),
      end: lands,
      endsFixed: true,
      legSegment: "last",
      endpoint: "arrival",
    },
  ];
}

export function transportSpans(item: VisitItem): Span[] {
  if (!item.departure || !item.arrival) return [visitSpan(item)];
  const departure = localEndpoint(item.departure);
  const arrival = localEndpoint(item.arrival);
  if (arrivesEarlier(item.departure, item.arrival)) return bothEnds(item, departure, arrival);
  const start = timeMinutes(departure.time);
  const localEnd = daysBetween(departure.date, arrival.date) * 1440 + timeMinutes(arrival.time);
  const backwards = localEnd <= start;
  const end = backwards
    ? start + Math.round((Date.parse(item.arrival.instant) - Date.parse(item.departure.instant)) / 60_000)
    : localEnd;
  const spans: Span[] = [];
  for (let offset = 0; offset * 1440 < end; offset++) {
    const first = offset === 0;
    const last = (offset + 1) * 1440 >= end;
    const landsOnSegment = last && !backwards && arrival.time !== "00:00";
    const date = addDays(departure.date, offset);
    spans.push({
      item: { ...item, date },
      start: first ? start : 0,
      end: Math.min(end - offset * 1440, 1440),
      legSegment: first ? (last ? "only" : "first") : last ? "last" : "middle",
      endpoint: item.landing ? (first ? "departure" : landsOnSegment ? "arrival" : undefined) : undefined,
    });
  }
  if (backwards || arrival.time === "00:00") {
    const minute = timeMinutes(arrival.time);
    spans.push({
      item: { ...item, date: arrival.date },
      start: minute,
      end: minute,
      legSegment: "marker",
      endpoint: "arrival",
    });
  }
  return spans;
}

function momentOf({ item, legSegment }: Span) {
  if (!legSegment) return instantAt(item.date, item.time, item.agendaZone);
  return (legSegment === "first" || legSegment === "only" ? item.departure! : item.arrival!).instant;
}

/** Puts each card on the right one of two days with the same date. */
export function calendarSpans(item: VisitItem, days: CalendarDay[]): Span[] {
  return transportSpans(item).map((span) => {
    const { day, shift } = dayAt(days, span.item.date, momentOf(span));
    return { ...span, day, start: span.start + shift, end: span.end + shift };
  });
}

export function endsLeg({ item, legSegment, end }: Span) {
  if (!item.arrival || !legSegment) return false;
  const { date, time } = localEndpoint(item.arrival);
  return legSegment === "marker" || (date === item.date && timeMinutes(time) === end);
}

export function agendaScale(hourHeight: number) {
  const minEvent = 19;
  function cardMinimum(span: Span) {
    if (span.endpoint) return span.newZone ? 70 : span.legSegment === "first" ? 58 : 49;
    return span.newZone ? 49 : minEvent;
  }

  function occupiedEnd(span: Span) {
    const minHeight = cardMinimum(span);
    return Math.max(span.end, span.start + ((minHeight + 4) / hourHeight) * 60);
  }

  function allocateLanes<T extends MinuteSpan>(
    spans: T[],
    spanEnd: (span: T) => number,
    spanWidth: (span: T) => number = () => 1,
    periods: MinuteSpan[] = [],
  ): Positioned<T>[] {
    const positioned: Positioned<T>[] = [];
    let group: Positioned<T>[] = [];
    let laneEnds: number[] = [];
    let laneWidths: number[] = [];

    function finishGroup() {
      const starts: number[] = [];
      let total = 0;
      for (const width of laneWidths) {
        starts.push(total);
        total += width;
      }
      const indent = group.some((span) => periods.some((p) => during(span, p))) ? separatePlansEdge : 0;
      group.forEach((span) => {
        span.indent = indent;
        span.width = laneWidths[span.lane]!;
        span.lane = starts[span.lane]!;
        span.lanes = total;
      });
      positioned.push(...group);
      group = [];
      laneEnds = [];
      laneWidths = [];
    }

    for (const span of [...spans].sort((a, b) => a.start - b.start || b.end - a.end)) {
      const start = span.start;
      if (laneEnds.length && start >= Math.max(...laneEnds)) finishGroup();
      let lane = laneEnds.findIndex((end) => end <= start);
      if (lane < 0) lane = laneEnds.length;
      laneEnds[lane] = spanEnd(span);
      laneWidths[lane] = Math.max(laneWidths[lane] ?? 1, spanWidth(span));
      group.push({ ...span, lane, lanes: 1, width: 1 });
    }
    finishGroup();
    return positioned;
  }

  function placement(
    span: Positioned<MinuteSpan>,
    from: number,
    minHeight = minEvent,
    gutter = 4,
    verticalInset = gutter ? 2 : 0,
  ): CSSProperties {
    const { indent = 0, raisedShare } = span;
    const room = indent ? `(${(raisedShare ?? 1) * 100}% - ${indent + 2}px)` : "100%";
    return {
      top: ((span.start - from) / 60) * hourHeight + verticalInset,
      height: Math.max(minHeight, ((span.end - span.start) / 60) * hourHeight - 2 * verticalInset),
      left: `calc(${room} * ${span.lane / span.lanes} + ${indent + gutter}px)`,
      width: `calc(${room} * ${span.width / span.lanes} - ${2 * gutter}px)`,
      ...(raisedShare ? { zIndex: 9 } : {}),
    };
  }

  /** A card taller than its time grows down, or up when it has to end where it ends. */
  function fitted(span: Span) {
    if (!span.endsFixed) return span;
    const least = ((cardMinimum(span) + 4) / hourHeight) * 60;
    return { ...span, start: Math.max(0, Math.min(span.start, span.end - least)) };
  }

  function layoutDay(day: string, spans: Span[], windows: SeparatePlansSpan[]) {
    const dayItems = spans.filter((span) => dayOfSpan(span) === day).map(fitted);

    const regions = new Map<string, RegionLayout>();
    const nested = new Set<Span>();
    for (const region of dayItems.filter((span) => span.item.holds)) {
      const children = dayItems.filter(
        (other) =>
          other.item.parentId === region.item.id && other.start >= region.start && other.start < region.end,
      );
      for (const visit of children) nested.add(visit);
      const visits = allocateLanes(children, (visit) => visit.end);
      regions.set(region.item.id, {
        visits,
        height: (Math.max(0, ...visits.map((visit) => visit.end - region.start)) * hourHeight) / 60,
        lanes: Math.max(1, ...visits.map((visit) => visit.lanes)),
      });
    }
    const visible = allocateLanes(
      dayItems.filter((span) => !nested.has(span)),
      (span) =>
        Math.max(
          occupiedEnd(span),
          span.start + (((regions.get(span.item.id)?.height ?? 0) + 2) * 60) / hourHeight,
        ),
      (span) => regions.get(span.item.id)?.lanes ?? 1,
      windows,
    );
    return {
      day,
      windows,
      regions,
      visible,
      columns: Math.max(1, ...visible.map((span) => span.lanes)),
    };
  }

  return { layoutDay, placement, cardMinimum };
}

type Plan = Positioned;
export type Gap = MinuteSpan & { before?: Plan; after?: Plan; divided?: boolean };

export function gapLocation(plan: Plan, side: "from" | "to") {
  const { item } = plan;
  if (item.options && !item.primaryOptionId) return "";
  return item.route?.[side] || item.location || item.region || item.title;
}

export function dayGaps(plans: Plan[], start: number, end: number, periods: MinuteSpan[] = []) {
  const gaps: Gap[] = [];
  let cursor = start;
  let before: Plan | undefined;
  for (const plan of plans) {
    if (plan.start > cursor) gaps.push({ start: cursor, end: plan.start, before, after: plan });
    if (plan.end >= cursor || !before) {
      cursor = plan.end;
      before = plan;
    }
  }
  if (cursor < end) gaps.push({ start: cursor, end, before });
  if (!periods.length) return gaps;
  const boundaries = periods.flatMap((p) => [p.start, p.end]);
  return gaps.flatMap((gap) => {
    const cuts = [gap.start, ...new Set(boundaries.filter((m) => gap.start < m && m < gap.end)), gap.end];
    return cuts.slice(1).map((end, i) => ({ ...gap, start: cuts[i]!, end, divided: cuts.length > 2 }));
  });
}

export function openLabel(gap: Gap) {
  if (gap.divided || (gap.before && gap.after)) return "";
  if (!gap.before && !gap.after) return "Free all day";
  return gap.after ? "Free until " + clockLabel(gap.end) : "Free from " + clockLabel(gap.start);
}
