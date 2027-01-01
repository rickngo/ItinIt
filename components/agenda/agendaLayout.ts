import type { CSSProperties } from "react";
import {
  type SelectedId,
  addDays,
  arrivesEarlier,
  type CalendarDay,
  dateOf,
  dayAt,
  instantAt,
  clockFields,
  daysBetween,
  localEndpoint,
  parentOf,
  type SeparatePlans,
  timeMinutes,
  type LegItem,
  type TimedItem,
  type VisitItem,
  clockLabel,
} from "@/lib/model";
import { sure } from "@/lib/sure";

type LocalTime = Pick<ReturnType<typeof localEndpoint>, "date" | "time">;
export type MinuteSpan = { start: number; end: number };
export type Span = MinuteSpan & {
  item: TimedItem;
  /** Only when it isn’t the item’s date. */
  day?: string;
  /** Minutes added when a plan is drawn on the evening before. */
  shift?: number;
  /** Whether this card is where a transport leg arrives. */
  arrives?: boolean;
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
  preview: (Partial<MinuteSpan> & { id: SelectedId }) | null,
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
  first: boolean;
  last: boolean;
  minimumEnd: number;
};

/** The immediately preceding contiguous day, without crossing Day 1 or a date-line flight. */
export function eveningBefore(days: CalendarDay[], day: string): string | undefined {
  const index = days.findIndex((shown) => shown.day === day);
  if (index <= 0) return;
  const previous = sure(days[index - 1]);
  const current = sure(days[index]);
  if (
    previous.date !== addDays(current.date, -1) ||
    previous.until !== undefined ||
    current.from !== undefined
  )
    return;
  return previous.day;
}

export function separatePlansSpans(
  separatePlans: SeparatePlans[],
  day: string,
  until: number,
  days: CalendarDay[] = [],
  cut = 0,
) {
  const dayEnd = 1440 + cut;
  const { since = -Infinity, before = Infinity } = days.find((shown) => shown.day === day) ?? {};
  return separatePlans
    .flatMap((separatePlans): SeparatePlansSpan[] => {
      const { start: from, end: to } = separatePlans.time;
      if (Date.parse(from.instant) >= before || Date.parse(to.instant) <= since) return [];
      const clock = clockFields(separatePlans.time);
      const found = dayAt(days, clock.date, from.instant);
      const rawStart = timeMinutes(clock.time) + found.shift;
      const nightShift = cut > 0 && rawStart < cut && eveningBefore(days, found.day) ? 1440 : 0;
      const offset = daysBetween(clock.date, dateOf(day)) * 1440;
      const start = timeMinutes(clock.time) - offset;
      const end = timeMinutes(clock.endTime) - offset;
      const later = offset + found.shift + nightShift;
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
        },
      ];
    })
    .sort((a, b) => a.start - b.start);
}

export const separatePlansEdge = 26;
export const during = (span: MinuteSpan, period: MinuteSpan) =>
  span.start < period.end && span.end > period.start;

export type ParentSpan = Span & { item: VisitItem };

const holds = (item: TimedItem) => item.kind === "visit" && !!item.holds;
export const isParent = (row: Positioned | Gap): row is Positioned<ParentSpan> =>
  "item" in row && holds(row.item);
export const isVisit = (row: Positioned | Gap): row is Positioned<Span> => "item" in row && !holds(row.item);

export const dayOfSpan = ({ day, item }: Span) => day ?? item.date;

function visitSpan(item: TimedItem): Span {
  const start = timeMinutes(item.time);
  const end = timeMinutes(item.endTime);
  return {
    item,
    start,
    end: end < start ? end + 1440 : end === start ? start + 60 : end,
  };
}

/** A flight home over the date line has a card where it leaves and one that ends where it lands. */
function bothEnds(item: LegItem, departure: LocalTime, arrival: LocalTime): Span[] {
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
      arrives: true,
      legSegment: "last",
      endpoint: "arrival",
    },
  ];
}

function legSpans(item: LegItem, cut = 0, shiftBefore = false): Span[] {
  const departure = localEndpoint(item.departure);
  const arrival = localEndpoint(item.arrival);
  if (arrivesEarlier(item.departure, item.arrival)) return bothEnds(item, departure, arrival);
  const rawStart = timeMinutes(departure.time);
  const rawLocalEnd = daysBetween(departure.date, arrival.date) * 1440 + timeMinutes(arrival.time);
  const backwards = rawLocalEnd <= rawStart;
  const rawEnd = backwards
    ? rawStart + Math.round((Date.parse(item.arrival.instant) - Date.parse(item.departure.instant)) / 60_000)
    : rawLocalEnd;
  const baseDate = shiftBefore ? addDays(departure.date, -1) : departure.date;
  const start = shiftBefore ? rawStart + 1440 : rawStart;
  const end = shiftBefore ? rawEnd + 1440 : rawEnd;
  const midnightMarker = cut === 0 && arrival.time === "00:00";
  const spans: Span[] = [];
  for (let offset = 0; offset * 1440 + (offset === 0 ? start : cut) < end; offset++) {
    const first = offset === 0;
    const last = (offset + 1) * 1440 + cut >= end;
    const landsOnSegment = last && !backwards && !midnightMarker;
    const date = addDays(baseDate, offset);
    spans.push({
      item: { ...item, date },
      start: first ? start : cut,
      end: Math.min(end - offset * 1440, 1440 + cut),
      legSegment: first ? (last ? "only" : "first") : last ? "last" : "middle",
      endpoint: item.landing ? (first ? "departure" : landsOnSegment ? "arrival" : undefined) : undefined,
      ...(landsOnSegment ? { arrives: true } : {}),
    });
  }
  if (backwards || midnightMarker) {
    const minute = timeMinutes(arrival.time);
    spans.push({
      item: { ...item, date: arrival.date },
      start: minute,
      end: minute,
      legSegment: "marker",
      endpoint: "arrival",
      arrives: true,
    });
  }
  return spans;
}

const spansOf = (item: TimedItem, cut: number) =>
  item.kind === "leg" ? legSpans(item, cut) : [visitSpan(item)];

export const transportSpans = (item: TimedItem) => spansOf(item, 0);

function momentOf({ item, legSegment }: Span) {
  if (item.kind !== "leg") return instantAt(item.date, item.time, item.agendaZone);
  return (legSegment === "first" || legSegment === "only" ? item.departure : item.arrival).instant;
}

/** Puts each card on the right day, shifting after-midnight starts under the evening before. */
export function calendarSpans(item: TimedItem, days: CalendarDay[], cut = 0, followParent = false): Span[] {
  if (item.kind === "leg" && !arrivesEarlier(item.departure, item.arrival)) {
    const dep = localEndpoint(item.departure);
    const depPlace = dayAt(days, dep.date, item.departure.instant);
    const depStart = timeMinutes(dep.time) + depPlace.shift;
    const prevDay = cut > 0 && depStart < cut ? eveningBefore(days, depPlace.day) : undefined;
    return legSpans(item, cut, Boolean(prevDay)).map((span) => {
      if (prevDay && (span.legSegment === "first" || span.legSegment === "only")) {
        return { ...span, day: prevDay };
      }
      const { day, shift } = dayAt(days, span.item.date, momentOf(span));
      if (span.legSegment === "marker" && cut > 0 && shift === 0 && span.start < cut) {
        const markerPrev = eveningBefore(days, day);
        if (markerPrev) return { ...span, day: markerPrev, start: span.start + 1440, end: span.end + 1440 };
      }
      return { ...span, day, start: span.start + shift, end: span.end + shift };
    });
  }
  return spansOf(item, cut).map((span) => {
    const { day, shift } = dayAt(days, span.item.date, momentOf(span));
    const placed: Span = {
      ...span,
      day,
      start: span.start + shift,
      end: span.end + shift,
      ...(shift ? { shift } : {}),
    };
    if (!span.legSegment && cut > 0 && (followParent || placed.start < cut)) {
      const prev = eveningBefore(days, day);
      if (prev)
        return {
          ...placed,
          day: prev,
          start: placed.start + 1440,
          end: placed.end + 1440,
          shift: (placed.shift ?? 0) + 1440,
        };
    }
    return placed;
  });
}

export function daySpans(items: TimedItem[], days: CalendarDay[], cut = 0): Span[] {
  if (cut <= 0) return items.flatMap((item) => calendarSpans(item, days));
  const shiftedParents = new Set<string>();
  for (const item of items) {
    if (!holds(item)) continue;
    const [first] = calendarSpans(item, days, cut);
    if (first && (first.shift ?? 0) >= 1440) shiftedParents.add(item.id);
  }
  return items.flatMap((item) => calendarSpans(item, days, cut, shiftedParents.has(parentOf(item) ?? "")));
}

export function endsLeg(span: Span) {
  if (span.arrives !== undefined) return span.arrives;
  const { item, legSegment, end } = span;
  if (item.kind !== "leg" || !legSegment) return false;
  const { date, time } = localEndpoint(item.arrival);
  return legSegment === "marker" || (date === item.date && timeMinutes(time) === end);
}

export function agendaScale(hourHeight: number, dayStart = 0, textScale = 1) {
  const minEvent = 19 * textScale;
  function cardMinimum(span: Span) {
    if (span.endpoint) return (span.newZone ? 70 : span.legSegment === "first" ? 58 : 49) * textScale;
    return span.newZone ? 49 * textScale : minEvent;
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
        span.width = sure(laneWidths[span.lane]);
        span.lane = sure(starts[span.lane]);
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
    return { ...span, start: Math.max(dayStart, Math.min(span.start, span.end - least)) };
  }

  function layoutDay(day: string, spans: Span[], windows: SeparatePlansSpan[]) {
    const dayItems = spans.filter((span) => dayOfSpan(span) === day).map(fitted);

    const regions = new Map<string, RegionLayout>();
    const nested = new Set<Span>();
    for (const region of dayItems.filter((span) => holds(span.item))) {
      const children = dayItems.filter(
        (other) =>
          parentOf(other.item) === region.item.id && other.start >= region.start && other.start < region.end,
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
  if (item.kind === "leg") return item.route[side];
  if (item.options && !item.primaryOptionId) return "";
  return item.location || item.region || item.title;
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
    return cuts.slice(1).map((end, i) => ({ ...gap, start: sure(cuts[i]), end, divided: cuts.length > 2 }));
  });
}

export function openLabel(gap: Gap) {
  if (gap.divided || (gap.before && gap.after)) return "";
  if (!gap.before && !gap.after) return "Free all day";
  return gap.after ? "Free until " + clockLabel(gap.end) : "Free from " + clockLabel(gap.start);
}
