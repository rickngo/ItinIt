"use client";

import { createPortal } from "react-dom";
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type PointerEvent,
} from "react";
import {
  BedDouble,
  ChevronLeft,
  ChevronRight,
  Clock3,
  GitFork,
  List,
  LogIn,
  LogOut,
  Mountain,
  Move,
  X,
  Plus,
  TriangleAlert,
} from "lucide-react";
import {
  agendaItems,
  addDays,
  clockFields,
  elapsedTime,
  endpointLabel,
  flightLandings,
  localEndpoint,
  zoneAtInstant,
  zoneForClock,
  daysBetween,
  DEFAULT_VISIT_DURATION,
  formatDate,
  formatTime,
  itemTitle,
  timeMinutes,
  tripDays,
  type Category,
  type Item,
  type Split,
  type TimeRange,
  type Trip,
} from "@/lib/model";
import { categoryColor, colorStyle, type Palette } from "./CategoryColors";
import {
  ACTIVITY_DRAG_TYPE,
  DRAFT_DRAG_TYPE,
  ENTRY_DRAG_TYPE,
  dragGrabOffset,
  getActivityDuration,
  getActivityGrabOffset,
  type DraftKind,
} from "./agendaDrag";
import { itemIcon } from "./itemIcons";
import "./agenda.css";

export type AgendaProps = {
  trip: Trip;
  colors?: Palette;
  readOnly?: boolean;
  focusDay?: string;
  pager?: HTMLElement | null;
  reveal?: { day: string; entry?: string; region?: string };
  onVisibleDay?: (day: string) => void;
  travelerId?: string;
  onEdit?: (id: string) => void;
  onEditSplit?: (id: string, mode?: "move") => void;
  onAddPathVisit?: (day: string, time: string, pathId: string) => void;
  onAddDraft?: (kind: DraftKind, day: string, time: string) => void;
  onAdd?: (
    day: string,
    time?: string,
    category?: Category,
    blockId?: string,
  ) => void;
  onMove?: (
    id: string,
    day: string,
    time?: string,
    blockId?: string,
    pathId?: string,
  ) => void;
  onResize?: (id: string, endTime: string) => void;
  onResizeSplit?: (id: string, endTime: string) => void;
};

const HOUR_HEIGHT = 68;
const REGION_HEADER_HEIGHT = 46;
const MIN_EVENT_HEIGHT = 38;
const MIN_LEG_HEIGHT = 53;
const MIN_EVENT_MINUTES = (MIN_EVENT_HEIGHT / HOUR_HEIGHT) * 60;
const categoryNames = {
  activity: "Activity",
  food: "Meal",
  hotel: "Stay",
  transport: "Transit",
};

type TimedItem = Item & { date: string; time: string };
type MinuteSpan = { start: number; end: number };
type Span = MinuteSpan & {
  item: TimedItem;
  endpoint?: "departure" | "arrival";
  legSegment?: "first" | "middle" | "last" | "only" | "marker";
};
type Positioned<T extends MinuteSpan = Span> = T & {
  lane: number;
  lanes: number;
  width: number;
};
type RegionLayout = {
  visits: Positioned[];
  height: number;
  lanes: number;
};
type SplitPath = {
  path: Split["paths"][number];
  visits: Positioned[];
  width: number;
};
type SplitSpan = MinuteSpan & {
  split: Split;
  day: string;
  paths: SplitPath[];
  unassigned: boolean;
  minimumEnd: number;
};
type DropTarget = {
  day: string;
  minute?: number;
  blockId?: string;
  pathId?: string;
  strip?: "stay" | "idea";
};
type Resize = {
  id: string;
  pointerId: number;
  minimumEnd: number;
  end: number;
  origin: number;
  moved: boolean;
};

function getSpan(item: TimedItem): Span {
  const start = timeMinutes(item.time);
  const end = item.endTime ? timeMinutes(item.endTime) : start + 60;
  return {
    item,
    start,
    end: end < start ? end + 1440 : end === start ? start + 60 : end,
  };
}

function transportSpans(item: TimedItem): Span[] {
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

function isTimed(item: Item): item is TimedItem {
  return Boolean(item.date && item.time);
}

function minuteTime(minutes: number) {
  return [Math.floor(minutes / 60), minutes % 60]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

function clockLabel(minutes: number) {
  const time = formatTime(minuteTime(minutes));
  const dayOffset = Math.floor(minutes / 1440);
  return dayOffset > 0 ? time + " +" + dayOffset : time;
}

function rangeLabel(start: number, end: number) {
  const first = clockLabel(start);
  const last = clockLabel(end);
  return end < 1440 && first.slice(-2) === last.slice(-2)
    ? first.slice(0, -3) + "–" + last
    : first + "–" + last;
}

function occupiedEnd(span: Span) {
  const minHeight = span.legSegment ? MIN_LEG_HEIGHT : MIN_EVENT_HEIGHT;
  return Math.max(span.end, span.start + (minHeight / HOUR_HEIGHT) * 60);
}

function regionVisitBounds(visit: Span, regionStart: number) {
  // Leave space for the outing header while keeping the endpoint on the grid when it fits.
  const top = Math.max(
    REGION_HEADER_HEIGHT,
    ((visit.start - regionStart) / 60) * HOUR_HEIGHT + 2,
  );
  const minHeight = visit.legSegment ? MIN_LEG_HEIGHT : MIN_EVENT_HEIGHT;
  return {
    top,
    bottom: Math.max(
      top + minHeight,
      ((visit.end - regionStart) / 60) * HOUR_HEIGHT - 2,
    ),
  };
}

function splitControlsHeight({ start, end }: MinuteSpan) {
  return Math.min(30, ((end - start) / 60) * HOUR_HEIGHT * 0.55);
}

function splitVisitBounds(visit: Span, split: MinuteSpan) {
  const controls = splitControlsHeight(split);
  const floor = Math.max(
    controls,
    ((split.end - split.start) / 60) * HOUR_HEIGHT - 9,
  );
  const top = Math.min(
    Math.max(controls, ((visit.start - split.start) / 60) * HOUR_HEIGHT + 2),
    Math.max(controls, floor - 18),
  );
  const minHeight = visit.legSegment ? MIN_LEG_HEIGHT : MIN_EVENT_HEIGHT;
  return {
    top,
    bottom: Math.min(
      floor,
      Math.max(
        top + minHeight,
        ((visit.end - split.start) / 60) * HOUR_HEIGHT - 2,
      ),
    ),
  };
}

function allocateLanes<T extends MinuteSpan>(
  spans: T[],
  spanEnd: (span: T) => number = (span) =>
    Math.max(span.end, span.start + MIN_EVENT_MINUTES),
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
  minHeight = MIN_EVENT_HEIGHT,
  gutter = 6,
): CSSProperties {
  return {
    top: ((span.start - from) / 60) * HOUR_HEIGHT + (gutter ? 2 : 0),
    height: Math.max(
      minHeight,
      ((span.end - span.start) / 60) * HOUR_HEIGHT - (gutter ? 4 : 0),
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
        REGION_HEADER_HEIGHT,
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
        ? span.end
        : Math.max(
            occupiedEnd(span),
            span.start +
              ((regions.get(span.item.id)?.height ?? 0) + 2) * 60 / HOUR_HEIGHT,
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
    columns: Math.max(
      1,
      ...visible
        .filter((span) => "split" in span || span.item.kind === "block")
        .map((span) => span.lanes),
    ),
  };
}

export default function Agenda({
  trip,
  colors = {},
  readOnly = false,
  focusDay,
  pager,
  reveal,
  onVisibleDay,
  travelerId,
  onEdit,
  onEditSplit,
  onAddPathVisit,
  onAddDraft,
  onAdd,
  onMove,
  onResize,
  onResizeSplit,
}: AgendaProps) {
  const items = useMemo(
    () => agendaItems(trip, travelerId),
    [trip, travelerId],
  );
  const landings = useMemo(() => flightLandings(trip), [trip]);
  const timed = useMemo(
    () => items.filter(isTimed).flatMap(transportSpans),
    [items],
  );
  const stays = items.filter((item) => item.kind === "stay");
  const travelDays = timed.filter((span) => span.legSegment).map((span) => span.item.date);
  const days = tripDays({
    startDate: [trip.startDate, ...travelDays].sort()[0],
    endDate: [trip.endDate, ...travelDays].sort().at(-1)!,
  });
  const visitEnds = useMemo(
    () => new Map(trip.visits.map((visit) => [visit.id, visit.time.end])),
    [trip.visits],
  );
  const dayAgenda = days.map((day) =>
    layoutDay(day, timed, trip.splits, visitEnds, travelerId),
  );
  const windows = dayAgenda.flatMap((day) => day.windows);
  const timelineSpans = [...timed, ...windows];
  const from = Math.min(
    7,
    ...timelineSpans.map((span) => Math.floor(span.start / 60)),
  );
  const until = Math.max(
    22,
    ...timelineSpans.map((span) => Math.ceil(span.end / 60)),
  );
  const widths = dayAgenda.map(({ columns, regions, windows }) => {
    const lane = regions.size
      ? "--ag-region-lane-min"
      : windows.length ? "--ag-split-lane-min" : "--ag-lane-min";
    return columns > 1
      ? `max(var(--ag-day-min), ${columns} * var(${lane}))`
      : "var(--ag-day-min)";
  });
  const hours = Array.from(
    { length: until - from },
    (_, index) => from + index,
  );
  const hasFlexible = items.some(
    (item) => item.date && !item.blockId && item.kind === "idea",
  );
  const canAdd = !readOnly && Boolean(onAdd);
  const canEdit = !readOnly && Boolean(onEdit);
  const canMove = !readOnly && Boolean(onMove);
  const canResize = !readOnly && Boolean(onResize);

  const scrollRef = useRef<HTMLDivElement>(null);
  const dragEntryRef = useRef<{
    item: Item;
    night?: string;
    grabOffset: number;
  } | null>(null);
  const resizeRef = useRef<Resize | null>(null);
  const resizedRef = useRef(false);
  const [scrollLimits, setScrollLimits] = useState({
    left: false,
    right: false,
  });
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  useEffect(() => {
    function clearDropTarget() {
      setDropTarget(null);
    }
    window.addEventListener("dragend", clearDropTarget);
    return () => window.removeEventListener("dragend", clearDropTarget);
  }, []);
  const [preview, setPreview] = useState<{ id: string; end: number } | null>(
    null,
  );
  const [openRegion, setOpenRegion] = useState<string | null>(null);
  const [selectedPaths, setSelectedPaths] = useState<Record<string, string>>({});
  const [previousReveal, setPreviousReveal] = useState(reveal);
  const [pathDropMenu, setPathDropMenu] = useState<string | null>(null);

  if (reveal !== previousReveal) {
    setPreviousReveal(reveal);
    const pathId = items.find((item) => item.id === reveal?.entry)?.pathId;
    const split = windows.find(({ paths }) =>
      paths.some(({ path }) => path.id === pathId),
    );
    if (split && pathId) selectPath(split.split.id, pathId);
  }

  function selectPath(splitId: string, pathId: string) {
    setSelectedPaths((current) => ({ ...current, [splitId]: pathId }));
  }

  useEffect(() => {
    if (!pathDropMenu) return;
    function closePathDropMenu() {
      setPathDropMenu(null);
    }
    window.addEventListener("dragend", closePathDropMenu);
    window.addEventListener("drop", closePathDropMenu);
    return () => {
      window.removeEventListener("dragend", closePathDropMenu);
      window.removeEventListener("drop", closePathDropMenu);
    };
  }, [pathDropMenu]);

  const dismissOnGridClick = useRef(false);
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  function closeStops() {
    setOpenRegion(null);
    trigger.current?.focus();
  }
  useEffect(() => {
    if (!openRegion) return;
    function outside(event: Event) {
      if (
        event.target instanceof Node &&
        !panel.current?.contains(event.target) &&
        !trigger.current?.contains(event.target)
      )
        setOpenRegion(null);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeStops();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [openRegion]);

  const horizontalPosition = useRef(0);
  const alignDay = useEffectEvent((box: HTMLElement, day = focusDay) => {
    if (!day || !box.clientWidth) return;
    const first = box.querySelector<HTMLElement>("[data-ag-header]");
    const header = box.querySelector<HTMLElement>(`[data-ag-header="${CSS.escape(day)}"]`);
    if (!first || !header) return;
    box.scrollLeft = header.offsetLeft - first.offsetLeft;
    horizontalPosition.current = box.scrollLeft;
    return header;
  });

  useEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    const update = () => {
      const left = box.scrollLeft > 3;
      const right = box.scrollLeft + box.clientWidth < box.scrollWidth - 3;
      setScrollLimits((previous) =>
        previous.left === left && previous.right === right
          ? previous
          : { left, right },
      );
    };
    // Day columns change width when a panel opens or the viewport changes.
    // Ignore a hidden tab so returning at the same width preserves free scrolling.
    let width = box.clientWidth;
    const observer = new ResizeObserver(() => {
      if (box.clientWidth && box.clientWidth !== width) {
        width = box.clientWidth;
        alignDay(box);
      }
      update();
    });
    observer.observe(box);
    const surface = box.firstElementChild;
    if (surface) observer.observe(surface);
    update();
    box.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      box.removeEventListener("scroll", update);
    };
  }, [days.length]);

  // Only align on initial preference load or an explicit jump. Observing a
  // different day during a pan must never snap the user back to a column.
  const hasDay = Boolean(focusDay);
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (box && hasDay) alignDay(box);
  }, [hasDay]);

  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box || !reveal) return;
    const header = alignDay(box, reveal.day);
    if (!header) return;
    if (reveal?.entry) {
      if (reveal.region) setOpenRegion(reveal.region);
      const selector = `[data-ag-entry="${CSS.escape(reveal.region || reveal.entry)}"]`;
      const match = box.querySelector<HTMLElement>(
        `[data-ag-day="${reveal.day}"] ${selector}`,
      ) ?? box.querySelector<HTMLElement>(selector);
      if (match) {
        const top =
          match.getBoundingClientRect().top - box.getBoundingClientRect().top;
        if (
          top < header.offsetHeight ||
          top + match.offsetHeight > box.clientHeight
        )
          box.scrollTop += top - header.offsetHeight - 12;
        box.scrollIntoView({ block: "nearest" });
      }
    }
  }, [reveal]);

  function page(direction: number) {
    const box = scrollRef.current;
    if (!box) return;
    const headers = Array.from(
      box.querySelectorAll<HTMLElement>("[data-ag-header]"),
    );
    const starts = headers.map(
      (header) => header.offsetLeft - headers[0].offsetLeft,
    );
    const next =
      direction > 0
        ? starts.find((start) => start > box.scrollLeft + 3)
        : starts.findLast((start) => start < box.scrollLeft - 3);
    box.scrollTo({
      left: next ?? (direction > 0 ? box.scrollWidth : 0),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }

  function dragProps(item: Item, night?: string) {
    return {
      draggable: canMove && !preview,
      onDragStart: (event: DragEvent) => {
        if (!canMove || resizeRef.current) {
          event.preventDefault();
          return;
        }
        event.stopPropagation();
        dragEntryRef.current = {
          item,
          night,
          grabOffset: dragGrabOffset(event),
        };
        event.dataTransfer.setData(ENTRY_DRAG_TYPE, item.id);
        event.dataTransfer.setData("text/plain", item.id);
        event.dataTransfer.effectAllowed = "move";
      },
      onDragEnd: () => {
        dragEntryRef.current = null;
        setDropTarget(null);
      },
    };
  }

  function acceptsDrop(event: DragEvent, target: DropTarget) {
    if (readOnly || target.day < trip.startDate || target.day > trip.endDate)
      return false;
    if (event.dataTransfer.types.includes(DRAFT_DRAG_TYPE)) {
      return Boolean(
        onAddDraft &&
          target.minute !== undefined &&
          !target.strip &&
          !target.blockId &&
          !target.pathId,
      );
    }
    const source = dragEntryRef.current?.item;
    return (
      canMove &&
      (event.dataTransfer.types.includes(ACTIVITY_DRAG_TYPE) ||
        event.dataTransfer.types.includes(ENTRY_DRAG_TYPE)) &&
      !(target.blockId && source?.kind === "block") &&
      !(target.pathId && source && (source.kind !== "visit" || source.blockId))
    );
  }

  function allowDrop(event: DragEvent, target: DropTarget) {
    const types = event.dataTransfer.types;
    if (!acceptsDrop(event, target)) {
      if (target.strip && types.includes(DRAFT_DRAG_TYPE)) setDropTarget(null);
      return false;
    }
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect =
      types.includes(ENTRY_DRAG_TYPE) ? "move" : "copy";
    setDropTarget((previous) =>
      previous?.day === target.day &&
      previous.minute === target.minute &&
      previous.blockId === target.blockId &&
      previous.pathId === target.pathId &&
      previous.strip === target.strip
        ? previous
        : target,
    );
    return true;
  }

  function drop(event: DragEvent, target: DropTarget) {
    if (!acceptsDrop(event, target)) return false;
    event.preventDefault();
    event.stopPropagation();
    setDropTarget(null);
    const draft = event.dataTransfer.getData(DRAFT_DRAG_TYPE);
    if (draft === "split" || draft === "transport") {
      if (target.minute === undefined || !onAddDraft) return false;
      onAddDraft(draft, target.day, minuteTime(target.minute));
      return true;
    }
    const id =
      event.dataTransfer.getData(ACTIVITY_DRAG_TYPE) ||
      event.dataTransfer.getData(ENTRY_DRAG_TYPE);
    if (!id) return false;
    const entry = items.find((item) => item.id === id);
    const isStay = entry
      ? entry.kind === "stay"
      : trip.activities.some(
          (activity) => activity.id === id && activity.kind === "hotel",
        );
    if (
      (target.strip === "stay" && !isStay) ||
      (target.strip === "idea" && isStay) ||
      (target.blockId && isStay) ||
      (target.pathId &&
        (isStay || (entry && (entry.kind !== "visit" || entry.blockId))))
    )
      return false;
    const originalNight = dragEntryRef.current?.night;
    const day =
      isStay && originalNight && entry?.date
        ? addDays(target.day, -daysBetween(entry.date, originalNight))
        : target.day;
    const blockId = target.blockId;
    const minute =
      target.minute ?? (entry?.time ? timeMinutes(entry.time) : undefined);
    dragEntryRef.current = null;
    onMove?.(
      id,
      day,
      minute === undefined ? undefined : minuteTime(minute),
      blockId,
      target.pathId,
    );
    return true;
  }

  function timeAtY(element: Element, clientY: number) {
    const elapsed =
      Math.floor(
        ((clientY - element.getBoundingClientRect().top) / HOUR_HEIGHT) * 4,
      ) * 15;
    return Math.max(from * 60, Math.min(until * 60 - 15, elapsed + from * 60));
  }

  function timeAtDrag(event: DragEvent, column: Element) {
    const grabOffset = event.dataTransfer.types.includes(ACTIVITY_DRAG_TYPE)
      ? getActivityGrabOffset()
      : dragEntryRef.current?.grabOffset ?? 0;
    return timeAtY(column, event.clientY - grabOffset);
  }

  function dropInPath(
    event: DragEvent,
    span: SplitSpan,
    pathId: string,
    fromPicker = false,
  ) {
    const column = event.currentTarget.closest("[data-ag-day]");
    const source = dragEntryRef.current?.item;
    const visit = source && isTimed(source) ? getSpan(source) : null;
    const minute = fromPicker
      ? visit?.start ?? span.start
      : column ? timeAtDrag(event, column) : span.start;
    const suggestedDuration = event.dataTransfer.types.includes(
      ACTIVITY_DRAG_TYPE,
    )
      ? getActivityDuration()
      : source?.suggestedDuration;
    const duration = visit
      ? visit.end - visit.start
      : suggestedDuration ??
        Math.min(DEFAULT_VISIT_DURATION, span.end - span.start);
    // Keep the proposed start inside the window when the visit fits.
    return {
      day: span.day,
      minute: Math.max(span.start, Math.min(span.end - duration, minute)),
      pathId,
    };
  }

  function resizeTo(minimumEnd: number, end: number) {
    return Math.min(47 * 60 + 59, Math.max(minimumEnd, end));
  }

  function beginResize(
    event: PointerEvent<HTMLButtonElement>,
    id: string,
    end: number,
    minimumEnd: number,
  ) {
    if (event.button !== 0) return;
    event.stopPropagation();
    resizedRef.current = false;
    resizeRef.current = {
      id,
      pointerId: event.pointerId,
      minimumEnd,
      end,
      origin: event.clientY,
      moved: false,
    };
    setPreview({ id, end });
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function resizeEnd(event: PointerEvent<HTMLButtonElement>) {
    const current = resizeRef.current;
    if (!current || current.pointerId !== event.pointerId) return null;
    return resizeTo(
      current.minimumEnd,
      current.end +
        Math.round(((event.clientY - current.origin) / HOUR_HEIGHT) * 4) * 15,
    );
  }

  function resizeHandle(span: Span | SplitSpan) {
    const split = "split" in span;
    const id = split ? span.split.id : span.item.id;
    const title = split ? `split ${span.split.title}` : itemTitle(span.item);
    const minimumEnd = split ? span.minimumEnd : span.start + 1;
    const save = split ? onResizeSplit : onResize;
    const edit = split ? onEditSplit : onEdit;
    return (
      <button
        className="ag-resize"
        type="button"
        aria-label={`Resize ${title}`}
        title="Drag or use the arrow keys to change the end time"
        onDragStart={(event) => event.preventDefault()}
        onPointerDown={(event) => beginResize(event, id, span.end, minimumEnd)}
        onPointerMove={(event) => {
          const end = resizeEnd(event);
          const current = resizeRef.current;
          if (
            end == null ||
            !current ||
            (!current.moved && Math.abs(event.clientY - current.origin) < 3)
          )
            return;
          current.moved = true;
          setPreview({ id: current.id, end });
        }}
        onPointerUp={(event) => {
          const current = resizeRef.current;
          const end = resizeEnd(event);
          resizeRef.current = null;
          setPreview(null);
          if (current?.moved && end != null) {
            resizedRef.current = true;
            if (end !== current.end) save?.(id, minuteTime(end));
          }
        }}
        onPointerCancel={() => {
          resizeRef.current = null;
          setPreview(null);
        }}
        onLostPointerCapture={() => {
          if (resizeRef.current) {
            resizeRef.current = null;
            setPreview(null);
          }
        }}
        onClick={() => {
          if (!resizedRef.current) edit?.(id);
          resizedRef.current = false;
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
          event.preventDefault();
          const end = resizeTo(
            minimumEnd,
            span.end + (event.key === "ArrowDown" ? 15 : -15),
          );
          if (end !== span.end) save?.(id, minuteTime(end));
        }}
      >
        <span aria-hidden="true" />
      </button>
    );
  }

  function itemColor(item: Item) {
    const source = trip.activities.find((a) => a.id === item.activityId);
    return colorStyle(
      categoryColor(item.category, source?.categoryIds ?? [], colors),
    );
  }

  function compactItem(
    item: Item,
    night?: string,
    stayAction?: "Check in" | "Check out",
  ) {
    const Icon =
      stayAction === "Check in"
        ? LogIn
        : stayAction === "Check out"
          ? LogOut
          : itemIcon(item.category, item.subcategory);
    const title = itemTitle(item);
    const label = item.kind === "idea" && item.blockId
      ? "Suggestion"
      : categoryNames[item.category];
    const content = (
      <>
        <Icon size={14} aria-hidden="true" />
        <span>{title}</span>
      </>
    );
    return (
      <div
        key={item.id}
        className={`ag-chip ag-${item.category}`}
        style={itemColor(item)}
        data-ag-entry={item.id}
        {...(stayAction !== "Check out" ? dragProps(item, night) : {})}
      >
        {canEdit ? (
          <button
            type="button"
            className="ag-chip-title"
            aria-label={stayAction ? `${stayAction} ${title}` : undefined}
            onClick={() => {
              if (item.blockId && openRegion === item.blockId) closeStops();
              onEdit?.(item.id);
            }}
            title={stayAction ? undefined : `${label} · ${title}`}
          >
            {content}
          </button>
        ) : (
          <div className="ag-chip-title">
            {stayAction && <span className="ag-sr">{stayAction}</span>}
            {content}
          </div>
        )}
        {stayAction && (
          <span className="ag-stay-tooltip" aria-hidden="true">{stayAction}</span>
        )}
      </div>
    );
  }

  function visitCard(
    span: Positioned,
    baseline: number,
    container?: "region" | MinuteSpan,
  ) {
    const { item, start } = span;
    const end = preview?.id === item.id ? preview.end : span.end;
    const Icon = itemIcon(item.category, item.subcategory);
    const landing = span.endpoint === "arrival";
    const time = landing && item.arrival
      ? formatTime(localEndpoint(item.arrival).time)
      : rangeLabel(start, end);
    const cardZone = landing ? item.arrival?.zone : item.agendaZone;
    const beforeLanding =
      landing && item.landing
        ? zoneAtInstant(
            trip.timeZone,
            landings,
            new Date(Date.parse(item.landing.instant) - 1).toISOString(),
          )
        : undefined;
    const clockChange =
      beforeLanding && beforeLanding !== cardZone
        ? `Clock changes from ${beforeLanding} to ${cardZone}`
        : "";
    const title = itemTitle(item);
    const count = item.options?.length ?? 0;
    const decision = count
      ? item.primaryOptionId
        ? count > 1
          ? `Chosen · ${count - 1} backup${count === 2 ? "" : "s"}`
          : "Chosen"
        : `Undecided · ${count} option${count === 1 ? "" : "s"}`
      : "";
    const location =
      count && !item.primaryOptionId
        ? ""
        : item.route
        ? `${item.route.from} → ${item.route.to}`
        : item.location;
    const bookedOptions = item.optionBookings
      ?.map((b) => item.options?.find((o) => o.id === b.activityId)?.title)
      .filter(Boolean);
    const bookingLabel = bookedOptions?.length
      ? "Booked: " + bookedOptions.join(", ")
      : item.booked
      ? "Booked"
      : "";
    const tall = end - start >= 50;
    const leg = span.legSegment && item.departure && item.arrival
      ? {
          route: item.route ? location : title,
          departure: endpointLabel(item.departure),
          arrival: endpointLabel(item.arrival),
          clocks: `${formatTime(localEndpoint(item.departure).time)} → ${formatTime(localEndpoint(item.arrival).time)}`,
          duration: elapsedTime(item.departure, item.arrival),
        }
      : undefined;
    const label = [
      title,
      categoryNames[item.category],
      time,
      location,
      leg && `Departs ${leg.departure}, arrives ${leg.arrival}, ${leg.duration}`,
      decision,
      bookingLabel,
      span.endpoint,
      landings.length > 0 && cardZone,
      clockChange,
      item.conflict && "Time conflict",
    ]
      .filter(Boolean)
      .join(", ");
    const cardStyle = placement(
      { ...span, end },
      baseline,
      leg ? MIN_LEG_HEIGHT : MIN_EVENT_HEIGHT,
      container ? 4 : 6,
    );
    if (container) {
      const bounds = container === "region"
        ? regionVisitBounds({ ...span, end }, baseline)
        : splitVisitBounds({ ...span, end }, container);
      cardStyle.top = bounds.top;
      cardStyle.height = bounds.bottom - bounds.top;
    }
    const content = leg ? (
      <>
        <span className="ag-event-meta">
          <span>
            {span.endpoint === "departure" && item.route
              ? "Departs " + item.route.from
              : landing && item.route
              ? (item.landing ? "Lands at " : "Arrives at ") + item.route.to
              : span.legSegment === "middle" ? "In transit" : title}
          </span>
          <span>{leg.duration}</span>
        </span>
        <span className="ag-event-name ag-activity-title">
          <Icon size={12} aria-hidden="true" />
          {leg.route}
        </span>
        <span className="ag-leg-times">{leg.clocks}</span>
        {end - start >= 80 && (
          <span className="ag-leg-times">
            <span>Departs · {leg.departure}</span>
            <span>Arrives · {leg.arrival}</span>
          </span>
        )}
        {item.conflict && end - start >= 100 &&
          <span className="ag-conflict ag-event-detail">Overlap</span>}
      </>
    ) : (
      <>
        <span className="ag-event-meta">
          {item.conflict && (
            <>
              <TriangleAlert
                size={12}
                className="ag-conflict"
                aria-hidden="true"
              />
              <span className="ag-conflict">Overlap</span>
            </>
          )}
          {!tall && !item.conflict && (
            <span className="ag-event-type">
              {decision || (item.route ? title : categoryNames[item.category])}
            </span>
          )}
        </span>
        <span className="ag-event-name ag-activity-title">
          <Icon size={12} aria-hidden="true" />
          {span.endpoint
            ? landing
              ? "Lands at " + item.route?.to
              : "Departs " + item.route?.from
            : item.route
            ? location
            : title}
        </span>
        {container === "region" && (
          <span className="ag-event-time">{time}</span>
        )}
        {tall && (
          <span className="ag-event-detail">
            {decision || (item.route ? title : categoryNames[item.category])}
            {!item.route && location && <span> · {location}</span>}
          </span>
        )}
      </>
    );
    return (
      <article
        key={item.id + (span.legSegment ?? "")}
        data-ag-entry={item.id}
        className={`ag-event ag-${item.category}${leg ? " ag-leg" : ""}${container === "region" ? " ag-region-visit" : ""}`}
        data-leg-segment={span.legSegment}
        style={{ ...cardStyle, ...itemColor(item) }}
        title={label}
        {...(!leg || span.legSegment === "first" || span.legSegment === "only"
          ? dragProps(item)
          : {})}
      >
        {canEdit ? (
          <button
            type="button"
            className="ag-event-title"
            aria-label={label}
            onClick={() => onEdit?.(item.id)}
          >
            {content}
          </button>
        ) : (
          <div className="ag-event-title">
            {content}
            {item.conflict && <span className="ag-sr">Time conflict</span>}
          </div>
        )}
        {canResize && !leg && resizeHandle(span)}
      </article>
    );
  }

  function regionCard(span: Positioned, layout: RegionLayout) {
    const { item, start } = span;
    const end = preview?.id === item.id ? preview.end : span.end;
    const day = item.date;
    const title = itemTitle(item);
    const suggestions = items.filter(
      (entry) => entry.blockId === item.id && !entry.time,
    );
    const expanded = openRegion === item.id;
    const showSuggestions = suggestions.length > 0 || canAdd || canMove;
    const summaryId = `ag-region-${item.id}`;
    const label = [
      title,
      "Region",
      rangeLabel(start, end),
      item.conflict && "Time conflict",
    ]
      .filter(Boolean)
      .join(", ");
    const dropInRegion = (event: DragEvent) => {
      const column = event.currentTarget.closest("[data-ag-day]");
      const minute = column ? timeAtDrag(event, column) : start;
      return { day, minute, blockId: item.id };
    };
    const style = placement(
      { ...span, end },
      from * 60,
      layout.height,
    );
    const content = (
      <>
        {item.conflict && (
          <span className="ag-event-meta">
            <TriangleAlert
              size={12}
              className="ag-conflict"
              aria-hidden="true"
            />
          </span>
        )}
        <span className="ag-event-name ag-activity-title">
          <Mountain size={13} aria-hidden="true" />
          {title}
        </span>
        <span className="ag-event-time">{rangeLabel(start, end)}</span>
      </>
    );
    return (
      <article
        key={item.id}
        data-ag-entry={item.id}
        className={`ag-region${expanded ? " ag-expanded" : ""}${dropTarget?.blockId === item.id ? " ag-over" : ""}`}
        style={style}
        title={label}
        {...dragProps(item)}
        onDragOver={(event) => allowDrop(event, dropInRegion(event))}
        onDrop={(event) => drop(event, dropInRegion(event))}
      >
        <div className="ag-region-header">
          {canEdit ? (
            <button
              type="button"
              className="ag-event-title"
              aria-label={label}
              onClick={() => onEdit?.(item.id)}
            >
              {content}
            </button>
          ) : (
            <div className="ag-event-title">
              {content}
              {item.conflict && <span className="ag-sr">Time conflict</span>}
            </div>
          )}
          <div className="ag-region-controls">
            {showSuggestions && (
              <button
                type="button"
                className="ag-suggestions-toggle"
                ref={expanded ? trigger : undefined}
                aria-controls={summaryId}
                aria-expanded={expanded}
                aria-label={`${
                  expanded ? "Hide" : "Show"
                } suggestions for ${title}`}
                title="Possible stops"
                onClick={() => setOpenRegion(expanded ? null : item.id)}
              >
                <List size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
        {layout.visits.map((visit) =>
          visitCard(visit, start, "region"),
        )}
        {canResize && resizeHandle(span)}
        {expanded && (
          <div
            className="ag-suggestions"
            id={summaryId}
            ref={panel}
            onDragOver={(event) => allowDrop(event, { day, blockId: item.id })}
            onDrop={(event) => drop(event, { day, blockId: item.id })}
          >
            <div className="ag-stops-heading">
              <strong>Possible stops</strong>
              <button
                type="button"
                aria-label="Close possible stops"
                onClick={closeStops}
              >
                <X size={16} />
              </button>
            </div>
            {suggestions.map((suggestion) => compactItem(suggestion))}
            {canAdd && (
              <button
                type="button"
                className="ag-empty"
                onClick={() => {
                  closeStops();
                  onAdd?.(day, undefined, undefined, item.id);
                }}
              >
                <Plus size={13} aria-hidden="true" /> Add suggestion
              </button>
            )}
          </div>
        )}
      </article>
    );
  }

  function splitWindow(span: Positioned<SplitSpan>) {
    const { split, start, paths, unassigned } = span;
    const active =
      paths.find(({ path }) => path.id === selectedPaths[split.id]) ??
      paths.find(({ visits }) => visits.length > 0) ?? paths[0];
    const { path, visits } = active;
    const layers = paths.filter((entry) => entry !== active).slice(0, 2);
    const accent = (entry: SplitPath) =>
      `ag-path-${split.paths.indexOf(entry.path) % 4}`;
    const editable = !readOnly && onEditSplit;
    const canAddToPath = !readOnly && !unassigned && onAddPathVisit;
    const end = preview?.id === split.id ? preview.end : span.end;
    const bounds = { start, end };
    const style = {
      ...placement(span, from * 60, 0, 4),
      top: ((start - from * 60) / 60) * HOUR_HEIGHT,
      height: ((end - start) / 60) * HOUR_HEIGHT,
      "--ag-stack-inset": `${layers.length * 6}px`,
      "--ag-split-controls-height": `${splitControlsHeight(bounds)}px`,
    } as CSSProperties;
    const timeId = `split-time-${split.id}`;
    const title = (
      <>
        <GitFork size={14} aria-hidden="true" />
        <span>{split.title}</span>
      </>
    );
    const travelers = readOnly
      ? ""
      : trip.travelers
          .filter((person) => path.travelerIds.includes(person.id))
          .map((person) => person.name)
          .join(", ");

    return (
      <div
        key={split.id}
        className="ag-split-window"
        data-ag-entry={split.id}
        aria-label={split.title}
        role="group"
        style={style}
      >
        {layers.map((layer, index) => (
          <div
            key={layer.path.id}
            className={`ag-split-layer ${accent(layer)}`}
            aria-hidden="true"
            style={{
              insetInlineEnd: 6 * index,
              insetBlock: `min(${4 - 2 * index}px, 20%)`,
            }}
          />
        ))}
        <div
          className={`ag-split-surface ${accent(active)}${
            dropTarget?.pathId === path.id ? " ag-path-drop" : ""
          }`}
          onDragOver={(event) => {
            if (!canAddToPath) return;
            setPathDropMenu(null);
            if (!allowDrop(event, dropInPath(event, span, path.id)))
              setDropTarget(null);
          }}
          onDrop={(event) => {
            if (canAddToPath) drop(event, dropInPath(event, span, path.id));
          }}
        >
          <span id={timeId} className="ag-sr">
            {rangeLabel(start, end)}
          </span>
          <div className="ag-split-tools">
            {editable ? (
              <button
                type="button"
                className="ag-split-title"
                aria-label={`Edit split ${split.title}`}
                aria-describedby={timeId}
                title={`Edit ${split.title}`}
                onClick={() => onEditSplit(split.id)}
              >
                {title}
              </button>
            ) : (
              <span className="ag-split-title" aria-describedby={timeId}>
                {title}
              </span>
            )}
            {paths.length > 1 ? (
              <div
                className="ag-split-picker"
                onDragOver={(event) => {
                  if (
                    !canAddToPath ||
                    !acceptsDrop(event, { day: span.day, pathId: path.id })
                  )
                    return;
                  event.preventDefault();
                  event.stopPropagation();
                  setDropTarget(null);
                  setPathDropMenu(split.id);
                }}
              >
                <select
                  aria-label={`Path for ${split.title}`}
                  title={travelers ? `${path.name} · ${travelers}` : path.name}
                  value={path.id}
                  onChange={(event) => selectPath(split.id, event.target.value)}
                >
                  {paths.map(({ path }) => (
                    <option key={path.id} value={path.id}>
                      {path.name}
                    </option>
                  ))}
                </select>
                {pathDropMenu === split.id && (
                  <div className="ag-split-drop-menu" role="group" aria-label="Drop on a path">
                    {paths.map(({ path: option }) => (
                      <button
                        key={option.id}
                        type="button"
                        className={dropTarget?.pathId === option.id ? "ag-path-drop" : undefined}
                        onDragOver={(event) =>
                          allowDrop(event, dropInPath(event, span, option.id, true))
                        }
                        onDrop={(event) => {
                          if (drop(event, dropInPath(event, span, option.id, true)))
                            selectPath(split.id, option.id);
                          setPathDropMenu(null);
                        }}
                        onClick={() => {
                          selectPath(split.id, option.id);
                          setPathDropMenu(null);
                        }}
                      >
                        {option.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <span className="ag-split-path-name" title={travelers || path.name}>
                {path.name}
              </span>
            )}
            {canAddToPath && (
              <button
                type="button"
                className="ag-split-action"
                aria-label={`Add a visit to ${path.name}`}
                title={`Add a visit to ${path.name}`}
                onClick={() =>
                  onAddPathVisit(span.day, minuteTime(start), path.id)
                }
              >
                <Plus size={14} aria-hidden="true" />
              </button>
            )}
            {editable && (
              <button
                type="button"
                className="ag-split-action ag-split-move"
                aria-label={`Move split ${split.title}`}
                title="Move split"
                onClick={() => onEditSplit(split.id, "move")}
              >
                <Move size={14} aria-hidden="true" /> <span>Move</span>
              </button>
            )}
          </div>
          <div
            key={path.id}
            className="ag-split-track"
            data-ag-path={path.id}
            role="group"
            aria-label={path.name}
            onClick={(event) => {
              if (
                !canAddToPath ||
                dismissOnGridClick.current ||
                event.target !== event.currentTarget
              )
                return;
              const column = event.currentTarget.closest("[data-ag-day]");
              if (!column) return;
              const minute = timeAtY(column, event.clientY);
              const slot = Math.max(start, Math.min(span.end - 1, minute));
              onAddPathVisit(span.day, minuteTime(slot), path.id);
            }}
          >
            {visits.length > 0
              ? visits.map((visit) => visitCard(visit, start, bounds))
              : (
                <span className="ag-split-empty">
                  {unassigned ? "No path assigned" : "No visits planned"}
                </span>
              )}
          </div>
          {!readOnly && onResizeSplit && resizeHandle(span)}
        </div>
      </div>
    );
  }

  const dayButtons = (
    <>
      <button
        type="button"
        aria-label="Previous day"
        onClick={() => page(-1)}
        disabled={!scrollLimits.left}
      >
        <ChevronLeft size={16} />
      </button>
      <button
        type="button"
        aria-label="Next day"
        onClick={() => page(1)}
        disabled={!scrollLimits.right}
      >
        <ChevronRight size={16} />
      </button>
    </>
  );

  return (
    <section className="ag-board" aria-label={`${trip.title} daily agenda`}>
      <div
        className="ag-scroll"
        ref={scrollRef}
        onScroll={(event) => {
          const box = event.currentTarget;
          if (
            !onVisibleDay ||
            Math.abs(box.scrollLeft - horizontalPosition.current) < 1
          )
            return;
          horizontalPosition.current = box.scrollLeft;
          const headers = Array.from(
            box.querySelectorAll<HTMLElement>("[data-ag-header]"),
          );
          const first = headers[0];
          if (!first) return;
          const nearest = headers.reduce((a, b) =>
            Math.abs(b.offsetLeft - first.offsetLeft - box.scrollLeft) <
            Math.abs(a.offsetLeft - first.offsetLeft - box.scrollLeft)
              ? b
              : a,
          );
          if (nearest.dataset.agHeader) onVisibleDay(nearest.dataset.agHeader);
        }}
        tabIndex={0}
        aria-label="Scroll through trip days and hours"
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null))
            setDropTarget(null);
        }}
      >
        <div
          className="ag-surface"
          style={
            {
              "--ag-hour": HOUR_HEIGHT + "px",
              "--ag-columns": widths
                .map((width) => `minmax(${width}, 1fr)`)
                .join(" "),
              "--ag-grid-min": `calc(var(--ag-gutter) + ${widths.join(" + ")})`,
            } as CSSProperties
          }
        >
          <div className="ag-row ag-head">
            <div className="ag-gutter ag-pager">
              {pager ? createPortal(dayButtons, pager) : dayButtons}
            </div>
            {days.map((day) => (
              <div className="ag-day-head" data-ag-header={day} key={day}>
                <div>
                  <span className="ag-weekday">
                    {formatDate(day, { weekday: "long" })}
                  </span>
                  <div className="ag-date">
                    {formatDate(day, { month: "short", day: "numeric" })}
                  </div>
                </div>
                {canAdd && day >= trip.startDate && day <= trip.endDate && (
                  <button
                    type="button"
                    className="ag-add"
                    aria-label={`Add an activity on ${day}`}
                    title="Add an activity"
                    onClick={() => onAdd?.(day)}
                  >
                    <Plus size={17} />
                  </button>
                )}
              </div>
            ))}
          </div>

          {landings.length > 0 && (
            <div
              className="ag-row ag-strip"
              aria-label="Itinerary clock changes"
            >
              <div className="ag-gutter ag-label">
                <Clock3 size={15} />
                <span>Local clock</span>
              </div>
              {days.map((day) => {
                const changes = landings.filter(
                  (end) => localEndpoint(end).date === day,
                );
                return (
                  <div className="ag-strip-cell ag-clock-changes" key={day}>
                    {changes.length
                      ? changes.map((end, index) => {
                          const local = localEndpoint(end);
                          const before = zoneAtInstant(
                            trip.timeZone,
                            landings,
                            new Date(Date.parse(end.instant) - 1).toISOString(),
                          );
                          return (
                            <div key={index}>
                              <strong>{formatTime(local.time)} landing</strong>
                              <br />
                              {before === end.zone
                                ? end.zone
                                : before + " → " + end.zone}
                            </div>
                          );
                        })
                      : zoneForClock(trip, day, "12:00", landings)}
                  </div>
                );
              })}
            </div>
          )}
          <div className="ag-row ag-strip ag-stays">
            <div className="ag-gutter ag-label">
              <BedDouble size={15} aria-hidden="true" />
              <span>Stay</span>
            </div>
            {days.map((day) => {
              const checkouts = stays.filter((stay) => stay.endDate === day);
              const checkins = stays.filter((stay) => stay.date === day);
              const ongoing = stays.filter(
                (stay) =>
                  stay.date && stay.endDate && stay.date < day && day < stay.endDate,
              );
              const hasTransition = checkouts.length > 0 || checkins.length > 0;
              const hasOngoing = ongoing.length > 0;
              return (
                <div
                  key={day}
                  className={`ag-strip-cell ag-stay-cell${hasTransition && hasOngoing ? " ag-stay-mixed" : ""}`}
                  data-ag-overnight={day}
                  onDragOver={(event) =>
                    allowDrop(event, { day, strip: "stay" })
                  }
                  onDrop={(event) => drop(event, { day, strip: "stay" })}
                >
                  {checkouts.length > 0 && (
                    <div className="ag-stay-group ag-stay-checkout">
                      {checkouts.map((stay) => compactItem(stay, undefined, "Check out"))}
                    </div>
                  )}
                  {checkins.length > 0 && (
                    <div className="ag-stay-group ag-stay-checkin">
                      {checkins.map((stay) => compactItem(stay, day, "Check in"))}
                    </div>
                  )}
                  {hasOngoing && (
                    <div className="ag-stay-group ag-stay-ongoing">
                      {ongoing.map((stay) => compactItem(stay, day))}
                    </div>
                  )}
                  {!hasTransition &&
                    !hasOngoing &&
                    day !== trip.endDate && (
                      <div className="ag-stay-group ag-stay-ongoing">
                        {canAdd ? (
                          <button
                            className="ag-empty"
                            type="button"
                            onClick={() => onAdd?.(day, undefined, "hotel")}
                          >
                            <Plus size={13} aria-hidden="true" /> Add stay
                          </button>
                        ) : (
                          <span className="ag-dash">—</span>
                        )}
                      </div>
                    )}
                </div>
              );
            })}
          </div>
          {hasFlexible && (
            <div className="ag-row ag-strip">
              <div className="ag-gutter ag-label">
                <Clock3 size={15} aria-hidden="true" />
                <span>Anytime</span>
              </div>
              {days.map((day) => (
                <div
                  key={day}
                  className="ag-strip-cell"
                  onDragOver={(event) =>
                    allowDrop(event, { day, strip: "idea" })
                  }
                  onDrop={(event) => drop(event, { day, strip: "idea" })}
                >
                  {items
                    .filter(
                      (item) =>
                        item.date === day &&
                        !item.blockId &&
                        item.kind === "idea",
                    )
                    .map((idea) => compactItem(idea))}
                </div>
              ))}
            </div>
          )}
          <div
            className="ag-row ag-timeline"
            style={{ height: hours.length * HOUR_HEIGHT }}
          >
            <div className="ag-gutter ag-axis">
              {hours.map((hour) => (
                <div className="ag-tick" key={hour}>
                  {formatTime(minuteTime(hour * 60)).replace(":00", "")}
                  {hour === 24 && <small> +1 day</small>}
                </div>
              ))}
            </div>
            {dayAgenda.map(({ day, regions, visible }) => {
              return (
                <div
                  key={day}
                  data-ag-day={day}
                  className={`ag-column${
                    dropTarget?.day === day ? " ag-over" : ""
                  }`}
                  onDragOver={(event) => {
                    if (pathDropMenu) setPathDropMenu(null);
                    allowDrop(event, {
                      day,
                      minute: timeAtDrag(event, event.currentTarget),
                    });
                  }}
                  onDrop={(event) =>
                    drop(event, {
                      day,
                      minute: timeAtDrag(event, event.currentTarget),
                    })
                  }
                  onPointerDownCapture={(event) => {
                    dismissOnGridClick.current = Boolean(
                      openRegion &&
                        (event.target === event.currentTarget ||
                          (event.target instanceof HTMLElement &&
                            event.target.matches("[data-ag-path]"))),
                    );
                  }}
                  onClick={(event) => {
                    if (dismissOnGridClick.current) {
                      dismissOnGridClick.current = false;
                      return;
                    }
                    if (
                      canAdd &&
                      day >= trip.startDate &&
                      day <= trip.endDate &&
                      event.target === event.currentTarget
                    )
                      onAdd?.(
                        day,
                        minuteTime(timeAtY(event.currentTarget, event.clientY)),
                      );
                  }}
                >
                  {dropTarget?.day === day &&
                    dropTarget.minute !== undefined && (
                      <div
                        className={
                          "ag-drop-line" +
                          (dropTarget.minute === from * 60
                            ? " ag-first-slot"
                            : "")
                        }
                        style={{
                          top: (dropTarget.minute / 60 - from) * HOUR_HEIGHT,
                        }}
                      >
                        <span>{clockLabel(dropTarget.minute)}</span>
                      </div>
                    )}
                  {visible.map((span) => {
                    if ("split" in span) return splitWindow(span);
                    const region = regions.get(span.item.id);
                    return region ? regionCard(span, region) : visitCard(span, from * 60);
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
