import type { CSSProperties } from "react";
import {
  addDays, clockFields, daysBetween, formatTime, localEndpoint, timeMinutes,
  type Item, type Split, type TimeRange,
} from "@/lib/model";

export type TimedItem = Item & { date: string; time: string };
export type MinuteSpan = { start: number; end: number };
export type Span = MinuteSpan & {
  item: TimedItem;
  endpoint?: "departure" | "arrival";
  legSegment?: "first" | "middle" | "last" | "only" | "marker";
};
export type Positioned<T extends MinuteSpan = Span> = T & {
  lane: number;
  lanes: number;
  width: number;
};
export type RegionLayout = {
  visits: Positioned[];
  height: number;
  lanes: number;
};
export type SplitPath = {
  path: Split["paths"][number];
  visits: Positioned[];
  width: number;
};
export type SplitSpan = MinuteSpan & {
  split: Split;
  day: string;
  paths: SplitPath[];
  unassigned: boolean;
  minimumEnd: number;
};
export function getSpan(item: TimedItem): Span {
  const start = timeMinutes(item.time);
  const end = item.endTime ? timeMinutes(item.endTime) : start + 60;
  return {
    item,
    start,
    end: end < start ? end + 1440 : end === start ? start + 60 : end,
  };
}

export function transportSpans(item: TimedItem): Span[] {
  if (!item.departure || !item.arrival) return [getSpan(item)];
  const departure = localEndpoint(item.departure);
  const arrival = localEndpoint(item.arrival);
  const start = timeMinutes(departure.time);
  const localEnd = daysBetween(departure.date, arrival.date) * 1440 + timeMinutes(arrival.time);
  // If the local clock goes backward across the route, draw the elapsed span
  // on the departure clock and mark the arrival on its own local date.
  const backwards = localEnd <= start;
  const end = backwards
    ? start + Math.round((Date.parse(item.arrival.instant) - Date.parse(item.departure.instant)) / 60_000)
    : localEnd;
  const spans: Span[] = [];
  for (let offset = 0; offset * 1440 < end; offset++) {
    const first = offset === 0;
    const last = (offset + 1) * 1440 >= end;
    const landsOnSegment = last && !backwards && arrival.time !== "00:00";
    spans.push({
      item: { ...item, date: addDays(departure.date, offset) },
      start: first ? start : 0,
      end: Math.min(end - offset * 1440, 1440),
      legSegment: first ? last ? "only" : "first" : last ? "last" : "middle",
      endpoint: item.landing
        ? first ? "departure" : landsOnSegment ? "arrival" : undefined
        : undefined,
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

export function isTimed(item: Item): item is TimedItem {
  return Boolean(item.date && item.time);
}

export function minuteTime(minutes: number) {
  return [Math.floor(minutes / 60), minutes % 60]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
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

// All positions, hit testing and lanes use the same measured pixels per hour.
export function agendaScale(hourHeight: number) {
  const regionHeader = 42;
  const minEvent = 19;
  function cardMinimum(span: Span) {
    if (span.endpoint) return 49;
    return minEvent;
  }

  function occupiedEnd(span: Span) {
    const minHeight = cardMinimum(span);
    return Math.max(span.end, span.start + ((minHeight + 4) / hourHeight) * 60);
  }

  function regionVisitBounds(visit: Span, regionStart: number) {
    // Leave space for the outing header while keeping the endpoint on the grid when it fits.
    const top = Math.max(
      regionHeader,
      ((visit.start - regionStart) / 60) * hourHeight + 2,
    );
    const minHeight = cardMinimum(visit);
    return {
      top,
      bottom: Math.max(
        top + minHeight,
        ((visit.end - regionStart) / 60) * hourHeight - 2,
      ),
    };
  }

  function splitHeight(span: MinuteSpan) {
    return Math.max(48, ((span.end - span.start) / 60) * hourHeight);
  }

  function splitControlsHeight({ start, end }: MinuteSpan) {
    return Math.min(30, Math.max(20, ((end - start) / 60) * hourHeight * 0.44));
  }

  function splitVisitBounds(visit: Span, split: MinuteSpan) {
    const controls = splitControlsHeight(split);
    const floor = Math.max(
      controls,
      splitHeight(split) - 7,
    );
    const top = Math.min(
      Math.max(controls, ((visit.start - split.start) / 60) * hourHeight + 2),
      Math.max(controls, floor - 18),
    );
    const minHeight = cardMinimum(visit);
    return {
      // The track starts below the controls, so its full area is a drop target.
      top: top - controls,
      bottom: Math.min(
        floor,
        Math.max(
          top + minHeight,
          ((visit.end - split.start) / 60) * hourHeight - 2,
        ),
      ) - controls,
    };
  }

  function allocateLanes<T extends MinuteSpan>(
    spans: T[],
    spanEnd: (span: T) => number,
    spanWidth: (span: T) => number = () => 1,
    spanStart: (span: T) => number = (span) => span.start,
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
      group.forEach((span) => {
        span.width = laneWidths[span.lane];
        span.lane = starts[span.lane];
        span.lanes = total;
      });
      positioned.push(...group);
      group = [];
      laneEnds = [];
      laneWidths = [];
    }

    for (const span of [...spans].sort(
      (a, b) => spanStart(a) - spanStart(b) || a.start - b.start || b.end - a.end,
    )) {
      const start = spanStart(span);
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
  ): CSSProperties {
    return {
      top: ((span.start - from) / 60) * hourHeight + (gutter ? 2 : 0),
      height: Math.max(
        minHeight,
        ((span.end - span.start) / 60) * hourHeight - (gutter ? 4 : 0),
      ),
      left: `calc(${(span.lane / span.lanes) * 100}% + ${gutter}px)`,
      width: `calc(${(span.width / span.lanes) * 100}% - ${2 * gutter}px)`,
    };
  }

  function layoutDay(
    day: string,
    spans: Span[],
    splits: Split[],
    visitEnds: Map<string, TimeRange["end"]>,
    travelerId?: string,
  ) {
    const dayItems = spans.filter((span) => span.item.date === day);

    const regions = new Map<string, RegionLayout>();
    const nested = new Set<Span>();
    for (const region of dayItems.filter((span) => span.item.kind === "block")) {
      const children = dayItems.filter(
        (other) =>
          other.item.blockId === region.item.id &&
          other.start >= region.start &&
          other.start < region.end,
      );
      for (const visit of children) nested.add(visit);
      const bounds = (visit: Span) => regionVisitBounds(visit, region.start);
      const visits = allocateLanes(
        children,
        (visit) => bounds(visit).bottom,
        undefined,
        (visit) => bounds(visit).top,
      );
      regions.set(region.item.id, {
        visits,
        height: Math.max(
          regionHeader,
          ...visits.map((visit) => bounds(visit).bottom),
        ) + 4,
        lanes: Math.max(1, ...visits.map((visit) => visit.lanes)),
      });
    }
    const assignedVisits = new Set<string>();
    const windows: SplitSpan[] = [];
    for (const split of splits) {
      const clock = clockFields(split.time);
      if (clock.date !== day) continue;
      const start = timeMinutes(clock.time);
      const end = timeMinutes(clock.endTime);
      const visitEndMinutes = split.paths.flatMap((path) =>
        path.visitIds.map((id) => {
          const end = visitEnds.get(id);
          return end
            ? timeMinutes(clockFields({ ...split.time, end }).endTime)
            : start;
        }),
      );
      const selected = travelerId
        ? split.paths.find((path) => path.travelerIds.includes(travelerId))
        : undefined;
      const unassigned = Boolean(travelerId && !selected);
      const paths = (selected ? [selected] : split.paths).map((path) => {
        const items = path.visitIds.flatMap((id) => {
          assignedVisits.add(id);
          return unassigned ? [] : dayItems.filter((span) => span.item.id === id);
        });
        const bounds = (visit: Span) => splitVisitBounds(visit, { start, end });
        const positioned = allocateLanes(
          items,
          (visit) => bounds(visit).bottom,
          undefined,
          (visit) => bounds(visit).top,
        );
        return {
          path,
          visits: positioned,
          width: Math.max(1, ...positioned.map((visit) => visit.lanes)),
        };
      });
      windows.push({
        split,
        day,
        start,
        end,
        paths,
        unassigned,
        minimumEnd: Math.max(start + 1, ...visitEndMinutes),
      });
    }
    windows.sort((a, b) => a.start - b.start);
    const shared = dayItems.filter(
      (span) => !nested.has(span) && !assignedVisits.has(span.item.id),
    );
    const visible = allocateLanes<SplitSpan | Span>(
      [...shared, ...windows],
      (span) =>
        "split" in span
          ? span.start + splitHeight(span) * 60 / hourHeight
          : Math.max(
              occupiedEnd(span),
              span.start +
                ((regions.get(span.item.id)?.height ?? 0) + 2) * 60 / hourHeight,
            ),
      (span) =>
        "split" in span
          ? Math.max(...span.paths.map((path) => path.width))
          : regions.get(span.item.id)?.lanes ?? 1,
    );
    return {
      day,
      windows,
      regions,
      visible,
      columns: Math.max(1, ...visible.map(span => span.lanes)),
    };
  }

  return { layoutDay, placement, regionVisitBounds, splitVisitBounds, splitHeight, splitControlsHeight, cardMinimum };
}

type Plan = Positioned<Span | SplitSpan>;
export type Gap = MinuteSpan & { before?: Plan; after?: Plan };

export function gapLocation(plan: Plan, side: "from" | "to") {
  if ("split" in plan) return "";
  const { item } = plan;
  if (item.options && !item.primaryOptionId) return "";
  return item.route?.[side] || item.location || item.region || item.title;
}

// Merge occupied intervals, including overlaps. A region or path stack
// occupies its whole window, so its children never create extra openings.
export function dayGaps(plans: Plan[], start: number, end: number) {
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
  return gaps;
}

export function openLabel(gap: Gap) {
  if (gap.before && gap.after) return "";
  if (!gap.before && !gap.after) return "Day open";
  if (gap.start < 12 * 60 && gap.end >= 12 * 60) return "Morning open";
  if (gap.start < 17 * 60 && gap.end >= 17 * 60) return "Afternoon open";
  if (gap.start < 20 * 60 && gap.end >= 21 * 60) return "Evening open";
  return "";
}
