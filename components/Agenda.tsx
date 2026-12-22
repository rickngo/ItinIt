"use client";

import { categoryNames } from "./items";
import { OutingHeader } from "./OutingHeader";
import { readableDays, timeGutter } from "./workspaceLayout";
import { dateRange } from "@/lib/accommodation";
import { useItineraryNames } from "./ItineraryNames";
import {
  Fragment,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import {
  BedDouble,
  ChevronDown,
  TrainFront,
  ChevronLeft,
  ChevronRight,
  Clock3,
  List,
  LogIn,
  LogOut,
  Backpack,
  X,
  Plus,
  TriangleAlert,
} from "lucide-react";
import { BookingMark } from "./BookingMark";
import {
  agendaItems,
  addDays,
  clockFields,
  pathFor,
  travelerNames,
  elapsedTime,
  endpointLabel,
  flightLandings,
  localEndpoint,
  zoneAtInstant,
  daysBetween,
  formatDate,
  formatTime,
  itemTitle,
  timeMinutes,
  tripDays,
  type Category,
  type Item,
  type Trip,
} from "@/lib/model";
import { nightInfo, stayWord } from "@/lib/accommodation";
import { useExpandingCardNames } from "./ExpandingNames";
import { zoneName, zonePlace } from "@/lib/timeZones";
import { categoryColor, colorStyle, type Palette } from "./CategoryColors";
import {
  ACTIVITY_DRAG_TYPE,
  DRAFT_DRAG_TYPE,
  ENTRY_DRAG_TYPE,
  dragGrabOffset,
  draggedActivity,
  getActivityGrabOffset,
  type DraftKind,
} from "./agendaDrag";
import { itemIcon } from "./itemIcons";
import {
  visitBookingLabel,
  CardContent,
  CardMarks,
  cardSettings,
  durationLabel,
  type CardSettings,
} from "./AgendaCard";
import { initialSettings, type AgendaSettings } from "./AgendaSettings";
import {
  agendaScale,
  clockLabel,
  dayGaps,
  gapLocation,
  openLabel,
  type Gap,
  splitSpans,
  isTimed,
  minuteTime,
  rangeLabel,
  transportSpans,
  type Span,
  type Positioned,
  type RegionLayout,
  type SplitSpan,
} from "./agendaLayout";
import { placementPreview } from "./agendaPreview";
import type { Selection } from "./selection";
import { dayPlaces, DayPlaces } from "./DayPlaces";
import "./agenda.css";

export type AgendaProps = {
  selection?: Selection;
  trip: Trip;
  colors?: Palette;
  readOnly?: boolean;
  saving?: boolean;
  overview?: boolean;
  focusDay?: string;
  editingDay?: string;
  /** Whether a side panel covers the last days. */
  panelOpen?: boolean;
  settings?: AgendaSettings;
  cards?: CardSettings;
  interest?: Map<string, { name: string }[]>;
  now?: { day: string; time: string };
  onAnytime?: () => void;
  onTransport?: (day: string, time: string, from: string, to: string) => void;
  workspaceAgenda?: boolean;
  reveal?: { day: string; now?: boolean; entry?: string; region?: string };
  onVisibleDay?: (day: string) => void;
  travelerId?: string;
  onEdit?: (id: string) => void;
  selfId?: string;
  onEditSplit?: (id: string) => void;
  publicGroups?: Record<string, number>;
  onPublicGroup?: (id: string, group: number) => void;
  onAddDraft?: (kind: DraftKind, day: string, time: string, journeyId?: string) => void;
  onAdd?: (day: string, time?: string, category?: Category, blockId?: string) => void;
  onMove?: (id: string, day: string, time?: string, blockId?: string, origin?: "drag") => void;
  onResize?: (id: string, endTime: string) => void;
  onResizeSplit?: (id: string, endTime: string) => void;
};

type DropTarget = {
  day: string;
  minute?: number;
  blockId?: string;
  sourceId?: string;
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

const dayHeaders = (box: Element) => Array.from(box.querySelectorAll<HTMLElement>("[data-ag-header]"));

/** The day whose column starts closest to the left edge. */
function nearestDay(box: HTMLElement) {
  const headers = dayHeaders(box);
  const distance = (h: HTMLElement) => Math.abs(h.offsetLeft - headers[0].offsetLeft - box.scrollLeft);
  return headers.length
    ? headers.reduce((a, b) => (distance(b) < distance(a) ? b : a)).dataset.agHeader
    : undefined;
}

/** How much of the calendar an open side panel hides. */
function panelCover(box: HTMLElement) {
  const panel = box.closest(".activity-stage")?.querySelector(":scope > .activity-panel:not([hidden])");
  return panel ? Math.max(0, box.getBoundingClientRect().right - panel.getBoundingClientRect().left) : 0;
}

function dayVisible(box: HTMLElement, header: HTMLElement) {
  const day = header.getBoundingClientRect();
  const { left } = box.getBoundingClientRect();
  return day.left >= left + timeGutter - 1 && day.right <= left + box.clientWidth - panelCover(box) + 1;
}

export default function Agenda({
  selection,
  trip,
  colors = {},
  readOnly = false,
  saving = false,
  overview = false,
  focusDay,
  editingDay,
  panelOpen,
  settings = initialSettings,
  cards = cardSettings.parse({}),
  interest,
  onTransport,
  onAnytime,
  now,
  workspaceAgenda,
  reveal,
  onVisibleDay,
  travelerId,
  onEdit,
  onEditSplit,
  selfId,
  publicGroups,
  onPublicGroup,
  onAddDraft,
  onAdd,
  onMove,
  onResize,
  onResizeSplit,
}: AgendaProps) {
  const labels = useItineraryNames();
  const items = useMemo(() => agendaItems(trip, travelerId), [trip, travelerId]);
  const landings = useMemo(() => flightLandings(trip, undefined, travelerId), [trip, travelerId]);
  const timed = useMemo(() => items.filter(isTimed).flatMap(transportSpans), [items]);
  const stays = items.filter((item) => item.kind === "stay");
  const places = useMemo(() => dayPlaces(items), [items]);
  const days = useMemo(() => {
    const dates = timed.map((span) => span.item.date);
    return tripDays({
      startDate: [trip.startDate, ...dates].sort()[0],
      endDate: [trip.endDate, ...dates].sort().at(-1)!,
    });
  }, [timed, trip.startDate, trip.endDate]);
  const overnights = useMemo(
    () =>
      new Map(
        tripDays(trip)
          .slice(0, -1)
          .map((day) => [day, nightInfo(trip, day, travelerId)]),
      ),
    [trip, travelerId],
  );
  const list = settings.list;
  const scrollRef = useRef<HTMLDivElement>(null);
  const pinned = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(500);
  const planningStart = timeMinutes(settings.start);
  const planningEnd = timeMinutes(settings.end) + (settings.end <= settings.start ? 1440 : 0);
  const today = now && timeMinutes(now.time);
  const bounds = useMemo(() => {
    const windows = trip.splits.map((split) => {
      const clock = clockFields(split.time);
      const end = timeMinutes(clock.endTime);
      const last = end % 1440;
      const start = timeMinutes(clock.time);
      return {
        start: end > 1440 && last ? Math.min(start, Math.max(0, last - 60)) : start,
        end: end > 1440 ? Math.max(1440, start + 60, last) : end,
      };
    });
    const spans = [...timed, ...windows];
    return {
      start: Math.min(...spans.map((span) => span.start)),
      end: Math.max(...spans.map((span) => span.end)),
    };
  }, [trip.splits, timed]);
  const from = Math.floor(Math.min(planningStart, bounds.start, today ?? Infinity) / 60);
  const until = Math.ceil(Math.max(planningEnd, bounds.end, today === undefined ? 0 : today + 1) / 60);
  const hourHeight = { Compact: 40, Comfortable: 53, Detailed: 86, "Fit day": available / (until - from) }[
    settings.zoom
  ];
  const { layoutDay, placement, cardMinimum } = useMemo(() => agendaScale(hourHeight), [hourHeight]);
  const dayAgenda = useMemo(
    () =>
      days.map((day) =>
        layoutDay(day, timed, splitSpans(trip.splits, day, from * 60, until * 60), from * 60),
      ),
    [days, layoutDay, timed, trip.splits, from, until],
  );
  const widths = dayAgenda.map(({ columns, regions }) => {
    const lane = regions.size ? "--ag-region-lane-min" : "--ag-lane-min";
    return !list && columns > 1 ? `max(var(--ag-day-min), ${columns} * var(${lane}))` : "var(--ag-day-min)";
  });
  const hours = Array.from({ length: until - from }, (_, index) => from + index);
  const hasFlexible = items.some((item) => item.date && !item.blockId && item.kind === "idea");
  const selecting = selection?.active;
  const severalMonths = trip.startDate.slice(0, 7) !== trip.endDate.slice(0, 7);
  function pick(id: string) {
    if (!selection || readOnly) return {};
    return {
      "aria-pressed": selecting ? selection.ids.includes(id) : undefined,
      ...selection.handlers(id, () => {
        // Range order follows visible dates and local times. A stay or
        // collapsed suggestion must never slip into a timed range.
        const source = items.find((i) => i.id === id);
        const rows =
          source?.kind === "stay" || source?.kind === "idea"
            ? items.filter((i) => i.kind === source.kind && i.blockId === source.blockId)
            : [...items.filter(isTimed), ...trip.splits.map((s) => ({ id: s.id, ...clockFields(s.time) }))];
        return rows
          .sort((a, b) => (a.date + "T" + a.time).localeCompare(b.date + "T" + b.time))
          .map((i) => i.id);
      }),
    };
  }
  // Selecting plans turns the add buttons off without taking them away.
  const showAdd = !readOnly && Boolean(onAdd);
  const canAdd = showAdd && !selecting;
  const canEdit = !readOnly && Boolean(onEdit);
  const canMove = !selecting && !readOnly && Boolean(onMove);
  const canResize = !selecting && !list && !readOnly && Boolean(onResize);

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
  const board = useRef<HTMLElement>(null);
  const cardName = useExpandingCardNames(board);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const edgeScroll = useRef({ frame: 0, speed: 0, lastTime: 0, remainder: 0 });

  function scrollWhileDragging(event: DragEvent<HTMLDivElement>) {
    const types = event.dataTransfer.types;
    if (!canMove || !(types.includes(ACTIVITY_DRAG_TYPE) || types.includes(ENTRY_DRAG_TYPE))) return;
    const box = event.currentTarget;
    const bounds = box.getBoundingClientRect();
    const left = bounds.left + box.clientLeft + (box.querySelector(".ag-pager")?.clientWidth ?? 0);
    const right = bounds.left + box.clientLeft + box.clientWidth - panelCover(box);
    const edge = Math.min(72, (right - left) / 3);
    const state = edgeScroll.current;
    // The left edge of the days starts after the pinned time gutter.
    const direction = event.clientX < left + edge ? -1 : 1;
    const distance = direction < 0 ? event.clientX - left : right - event.clientX;
    const strength = edge > 0 ? Math.max(0, Math.min(1, 1 - distance / edge)) : 0;
    const speed = direction * 780 * strength;
    if (!speed) {
      stopEdgeScroll();
      return;
    }
    if (Math.sign(speed) !== Math.sign(state.speed)) state.remainder = 0;
    state.speed = speed;
    if (state.frame) return;

    function pan(now: number) {
      // A frame can carry a time from just before the pan began. Never step backward for it.
      const elapsed = Math.max(0, Math.min(now - state.lastTime, 32));
      state.lastTime = now;
      const distance = state.remainder + (state.speed * elapsed) / 1000;
      const step = Math.trunc(distance);
      state.remainder = distance - step;
      if (step) box.scrollLeft += step;
      if (state.speed < 0 ? box.scrollLeft <= 0 : box.scrollLeft + box.clientWidth >= box.scrollWidth - 1) {
        stopEdgeScroll();
        return;
      }
      state.frame = requestAnimationFrame(pan);
    }
    state.lastTime = performance.now();
    state.frame = requestAnimationFrame(pan);
  }

  function stopEdgeScroll() {
    const state = edgeScroll.current;
    cancelAnimationFrame(state.frame);
    state.frame = 0;
    state.speed = 0;
    state.remainder = 0;
  }

  useEffect(() => {
    function clearDropTarget() {
      stopEdgeScroll();
      setDropTarget(null);
    }
    window.addEventListener("dragend", clearDropTarget);
    window.addEventListener("drop", clearDropTarget, true);
    return () => {
      stopEdgeScroll();
      window.removeEventListener("dragend", clearDropTarget);
      window.removeEventListener("drop", clearDropTarget, true);
    };
  }, []);
  const [preview, setPreview] = useState<{ id: string; end: number } | null>(null);
  const feedback = useMemo(() => {
    if (preview) {
      const split = dayAgenda.flatMap((day) => day.windows).find((w) => w.split.id === preview.id && w.last);
      return placementPreview(
        trip,
        items,
        split ? { ...preview, end: preview.end + split.offset } : preview,
        travelerId,
      );
    }
    if (dropTarget?.minute === undefined) return;
    return placementPreview(
      trip,
      items,
      {
        ...dropTarget,
        minute: dropTarget.minute,
        id: dropTarget.sourceId,
      },
      travelerId,
    );
  }, [dropTarget, preview, trip, items, travelerId, dayAgenda]);
  // Keep the live range on screen even when the pointer is against the
  // pinned header or the bottom edge of the scrollport.
  const proposal = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = scrollRef.current;
    const line = proposal.current;
    if (!box || !line || list) return;
    const update = () => {
      const top = line.getBoundingClientRect().top - box.getBoundingClientRect().top;
      const height = line.querySelector<HTMLElement>(".ag-feedback")?.offsetHeight ?? 0;
      line.classList.toggle("ag-first-slot", top < (pinned.current?.offsetHeight ?? 0) + 26);
      line.classList.toggle("ag-last-slot", top + height + 6 > box.clientHeight);
    };
    update();
    box.addEventListener("scroll", update);
    return () => box.removeEventListener("scroll", update);
  }, [feedback, list, hourHeight]);
  const [openRegion, setOpenRegion] = useState<string | null>(null);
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
  const firstDay = useRef<string>(undefined);
  const setHorizontal = (box: HTMLElement, left: number) => {
    box.scrollLeft = left;
    horizontalPosition.current = box.scrollLeft;
    firstDay.current = nearestDay(box);
  };
  const alignDay = useEffectEvent((box: HTMLElement, day = firstDay.current ?? focusDay) => {
    if (!day || !box.clientWidth) return;
    const first = box.querySelector<HTMLElement>("[data-ag-header]");
    const header = box.querySelector<HTMLElement>(`[data-ag-header="${CSS.escape(day)}"]`);
    if (!first || !header) return;
    setHorizontal(box, header.offsetLeft - first.offsetLeft);
    return header;
  });

  // The day the traveler clicked. A stay or journey can also start on another one.
  const clickedDay = useRef<string>(undefined);
  function rememberClickedDay(event: MouseEvent<HTMLElement>) {
    const { left, width } = (event.target as Element).getBoundingClientRect();
    clickedDay.current = dayHeaders(event.currentTarget).find((header) => {
      const column = header.getBoundingClientRect();
      return column.left <= left + width / 2 && left + width / 2 < column.right;
    })?.dataset.agHeader;
    // Only a panel opened by this same click uses it.
    setTimeout(() => {
      clickedDay.current = undefined;
    });
  }

  // A side panel covers the last days. Scroll by the fewest whole days that bring
  // the item out from under it, and go back when the panel closes.
  const shifted = useRef<{ from: number; to: number }>(undefined);
  const clearPanel = useEffectEvent((box: HTMLElement) => {
    if (!box.clientWidth || window.innerWidth <= 730) return;
    const limit = (left: number) => Math.min(left, box.scrollWidth - box.clientWidth);
    const last = shifted.current;
    // Scrolling by hand gives up the earlier position.
    const from = last && Math.abs(box.scrollLeft - limit(last.to)) < 2 ? last.from : undefined;
    if (!panelOpen) {
      shifted.current = undefined;
      if (from !== undefined) setHorizontal(box, from);
      return;
    }
    const day = clickedDay.current ?? editingDay;
    const headers = dayHeaders(box);
    const header = headers.find((h) => h.dataset.agHeader === day);
    if (!header || dayVisible(box, header)) return;
    const before = box.scrollLeft;
    const start = (h: HTMLElement) => h.offsetLeft - headers[0].offsetLeft;
    const room = box.clientWidth - timeGutter - panelCover(box);
    // The earliest first column that still shows the whole day.
    const target =
      start(header) < before
        ? header
        : (headers.find((h) => start(h) >= start(header) + header.offsetWidth - room - 1) ?? header);
    setHorizontal(box, Math.min(start(target), start(header)));
    shifted.current = { from: from ?? before, to: box.scrollLeft };
  });
  const updateLimits = useEffectEvent((box: HTMLElement) => {
    const left = box.scrollLeft > 3;
    const right = box.scrollLeft + box.clientWidth < box.scrollWidth - 3;
    setScrollLimits((previous) =>
      previous.left === left && previous.right === right ? previous : { left, right },
    );
  });

  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    const update = () => updateLimits(box);
    // Day columns change width when the Library opens or the viewport changes.
    // Ignore a hidden tab so returning at the same width preserves free scrolling.
    let width = box.clientWidth;
    const sizeDays = () => {
      if (workspaceAgenda && width) box.style.setProperty("--auto-days", String(readableDays(width)));
    };
    if (workspaceAgenda && !box.style.getPropertyValue("--auto-days")) {
      sizeDays();
      alignDay(box);
    }
    const measure = () => {
      if (box.clientHeight && pinned.current) {
        const header = pinned.current.offsetHeight;
        const anytime = box.querySelector<HTMLElement>(".ag-anytime");
        const height = anytime?.offsetHeight ?? 0;
        // Keep a short Anytime strip in sight without covering the working hours.
        const pin =
          workspaceAgenda && window.innerWidth > 730 && height <= Math.min(90, box.clientHeight / 5);
        anytime?.style.setProperty("top", pin ? header + "px" : "auto");
        const reserved = header + height + (box.querySelector(".ag-clocks")?.clientHeight ?? 0);
        setAvailable(Math.max(120, box.clientHeight - reserved - 3));
        box.style.setProperty("--ag-pinned-height", header + (pin ? height : 0) + "px");
        box.style.scrollPaddingTop = header + (pin ? height : 0) + "px";
      }
      if (box.clientWidth && box.clientWidth !== width) {
        width = box.clientWidth;
        sizeDays();
        shifted.current = undefined;
        alignDay(box);
        clearPanel(box);
      }
      update();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    if (pinned.current) observer.observe(pinned.current);
    box.querySelectorAll(".ag-anytime,.ag-clocks").forEach((row) => observer.observe(row));
    const surface = box.firstElementChild;
    if (surface) observer.observe(surface);
    box.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      box.removeEventListener("scroll", update);
    };
  }, [days.length, settings.anytime, hasFlexible, landings.length, workspaceAgenda, overview, list]);

  // Only align on initial preference load or an explicit jump. Observing a
  // different day during a pan must never snap the user back to a column.
  const hasDay = Boolean(focusDay);
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (box && hasDay) alignDay(box);
  }, [hasDay, settings.days, list, travelerId, overview]);

  // Preserve the top working time across zoom levels and separate scroll
  // positions for the proportional and chronological views.
  const previous = useRef({ list, hourHeight, gridTop: 0, listTop: 0 });
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    const last = previous.current;
    if (list !== last.list) {
      box.scrollTop = list ? last.listTop : last.gridTop;
    } else if (!list && last.hourHeight !== hourHeight) {
      box.scrollTop = (last.gridTop * hourHeight) / last.hourHeight;
    }
    last.list = list;
    last.hourHeight = hourHeight;
  }, [hourHeight, list]);

  // Runs before a reveal, so that saving returns to the earlier position first.
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    clearPanel(box);
    updateLimits(box);
  }, [panelOpen, editingDay]);

  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box || !reveal) return;
    const shown = box.querySelector<HTMLElement>(`[data-ag-header="${CSS.escape(reveal.day)}"]`);
    // A day already in view stays where it is.
    const header = shown && box.clientWidth && dayVisible(box, shown) ? shown : alignDay(box, reveal.day);
    if (!header) return;
    const inset = parseFloat(box.style.scrollPaddingTop) || header.offsetHeight;
    if (reveal.now) {
      const line = box.querySelector<HTMLElement>(".ag-now");
      if (line)
        box.scrollTop +=
          line.getBoundingClientRect().top - box.getBoundingClientRect().top - (inset + box.clientHeight) / 2;
    }
    if (reveal.entry) {
      if (reveal.region) setOpenRegion(reveal.region);
      const selector = `[data-ag-entry="${CSS.escape(reveal.region || reveal.entry)}"]`;
      const match =
        box.querySelector<HTMLElement>(`[data-ag-day="${reveal.day}"] ${selector}`) ??
        box.querySelector<HTMLElement>(selector);
      if (match) {
        const top = match.getBoundingClientRect().top - box.getBoundingClientRect().top;
        const limit = match.closest(".ag-anytime") ? (pinned.current?.offsetHeight ?? 0) : inset;
        if (top < limit || top + match.offsetHeight > box.clientHeight) box.scrollTop += top - limit - 12;
        box.scrollIntoView({ block: "nearest" });
        match.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
      }
    }
  }, [reveal]);

  const paging = useRef<number>(undefined);
  function page(direction: number) {
    const box = scrollRef.current;
    if (!box) return;
    const headers = dayHeaders(box);
    const starts = headers.map((header) => header.offsetLeft - headers[0].offsetLeft);
    // Quick clicks count from the day the calendar is still moving to.
    const from = paging.current ?? box.scrollLeft;
    const next =
      direction > 0 ? starts.find((start) => start > from + 3) : starts.findLast((start) => start < from - 3);
    const left = Math.min(next ?? (direction > 0 ? box.scrollWidth : 0), box.scrollWidth - box.clientWidth);
    paging.current = left;
    box.scrollTo({
      left,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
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

  function draggingStay() {
    const source = dragEntryRef.current?.item;
    return source
      ? source.kind === "stay"
      : trip.activities.some((a) => a.id === draggedActivity() && a.kind === "hotel");
  }

  function acceptsDrop(event: DragEvent, target: DropTarget) {
    if (selecting || readOnly || target.day < trip.startDate || target.day > trip.endDate) return false;
    if (event.dataTransfer.types.includes(DRAFT_DRAG_TYPE)) {
      return Boolean(onAddDraft && target.minute !== undefined && !target.strip && !target.blockId);
    }
    const source = dragEntryRef.current?.item;
    if (source?.departure && (target.strip || target.blockId)) return false;
    if (draggingStay()) return canMove && !target.blockId && target.strip !== "idea";
    if (target.strip === "stay") return false;
    return (
      canMove &&
      (event.dataTransfer.types.includes(ACTIVITY_DRAG_TYPE) ||
        event.dataTransfer.types.includes(ENTRY_DRAG_TYPE)) &&
      !(target.blockId && source?.kind === "block")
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
    event.dataTransfer.dropEffect = types.includes(ENTRY_DRAG_TYPE) ? "move" : "copy";
    target.sourceId = dragEntryRef.current?.item.id ?? draggedActivity();
    // Dropping a hotel anywhere on the day targets the overnight row.
    if (draggingStay()) {
      target.strip = "stay";
      target.minute = undefined;
    }
    setDropTarget((previous) =>
      previous?.day === target.day &&
      previous.minute === target.minute &&
      previous.blockId === target.blockId &&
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
      onAddDraft(
        draft,
        target.day,
        minuteTime(target.minute),
        event.dataTransfer.getData("application/x-itinit-journey"),
      );
      return true;
    }
    const id = event.dataTransfer.getData(ACTIVITY_DRAG_TYPE) || event.dataTransfer.getData(ENTRY_DRAG_TYPE);
    if (!id) return false;
    const entry = items.find((item) => item.id === id);
    const isStay = entry
      ? entry.kind === "stay"
      : trip.activities.some((activity) => activity.id === id && activity.kind === "hotel");
    if (
      (target.strip === "stay" && !isStay) ||
      (target.strip === "idea" && isStay) ||
      (target.blockId && isStay)
    )
      return false;
    const originalNight = dragEntryRef.current?.night;
    const day =
      isStay && originalNight && entry?.date
        ? addDays(target.day, -daysBetween(entry.date, originalNight))
        : target.day;
    const blockId = target.blockId;
    const minute =
      target.strip === "idea" || isStay
        ? undefined
        : (target.minute ?? (entry?.time ? timeMinutes(entry.time) : undefined));
    dragEntryRef.current = null;
    onMove?.(id, day, minute === undefined ? undefined : minuteTime(minute), blockId, "drag");
    return true;
  }

  function timeAtY(element: Element, clientY: number) {
    const elapsed = Math.floor(((clientY - element.getBoundingClientRect().top) / hourHeight) * 4) * 15;
    return Math.max(from * 60, Math.min(until * 60 - 15, elapsed + from * 60));
  }

  function timeAtDrag(event: DragEvent, column: Element) {
    if (list) {
      const line = (event.target as Element).closest<HTMLElement>("[data-minute]");
      return line ? Number(line.dataset.minute) : planningStart;
    }
    const grabOffset = event.dataTransfer.types.includes(ACTIVITY_DRAG_TYPE)
      ? getActivityGrabOffset()
      : (dragEntryRef.current?.grabOffset ?? 0);
    return timeAtY(column, event.clientY - grabOffset);
  }

  function resizeTo(minimumEnd: number, end: number) {
    return Math.min(47 * 60 + 59, Math.max(minimumEnd, end));
  }

  function beginResize(event: PointerEvent<HTMLButtonElement>, id: string, end: number, minimumEnd: number) {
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
      current.end + Math.round(((event.clientY - current.origin) / hourHeight) * 4) * 15,
    );
  }

  function resizeHandle(span: Span | SplitSpan) {
    const split = "split" in span;
    const id = split ? span.split.id : span.item.id;
    const title = split ? "separate plans" : itemTitle(span.item);
    const minimumEnd = split
      ? Math.max(
          span.minimumEnd,
          ...trip.visits
            .filter((v) => span.split.paths.some((p) => p.visitIds.includes(v.id)) && !v.attendance?.crossing)
            .map(
              (v) => timeMinutes(clockFields({ ...span.split.time, end: v.time.end }).endTime) - span.offset,
            ),
        )
      : span.start + 1;
    const offset = split ? span.offset : 0;
    const save = (id: string, end: string) =>
      split ? onResizeSplit?.(id, minuteTime(timeMinutes(end) + offset)) : onResize?.(id, end);
    const edit = split ? onEditSplit : onEdit;
    return (
      <button
        className="ag-resize"
        type="button"
        aria-label={`Resize ${title}`}
        onDragStart={(event) => event.preventDefault()}
        onPointerDown={(event) => beginResize(event, id, span.end, minimumEnd)}
        onPointerMove={(event) => {
          const end = resizeEnd(event);
          const current = resizeRef.current;
          if (end == null || !current || (!current.moved && Math.abs(event.clientY - current.origin) < 3))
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
          const end = resizeTo(minimumEnd, span.end + (event.key === "ArrowDown" ? 15 : -15));
          if (end !== span.end) save?.(id, minuteTime(end));
        }}
      >
        <span aria-hidden="true" />
      </button>
    );
  }

  function itemColor(item: Item) {
    const source = trip.activities.find((a) => a.id === item.activityId);
    return colorStyle(categoryColor(item.category, source?.categoryIds ?? [], colors));
  }

  function compactItem(item: Item, night?: string, stayAction?: "Check in" | "Check out") {
    const Icon =
      stayAction === "Check in"
        ? LogIn
        : stayAction === "Check out"
          ? LogOut
          : itemIcon(item.category, item.subcategory);
    const title = itemTitle(item);
    const description = [
      night && formatDate(night, { weekday: "long", month: "long", day: "numeric" }),
      item.reservedStay
        ? "Check booking · Booked for " + dateRange(item.reservedStay)
        : item.booked && "Booked",
    ]
      .filter(Boolean)
      .join(" · ");
    const content = (
      <>
        <Icon size={14} aria-hidden="true" />
        <span data-name>{title}</span>
        {(item.reservedStay || item.booked) && (
          <BookingMark
            mismatch={!!item.reservedStay}
            label={
              item.reservedStay ? "Check booking · Booked for " + dateRange(item.reservedStay) : "Booked"
            }
          />
        )}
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
            {...pick(item.id)}
            className="ag-chip-title"
            data-hint={stayAction}
            aria-label={stayAction ? `${stayAction} ${title}` : title}
            aria-description={description || undefined}
            onClick={() => {
              if (item.blockId && openRegion === item.blockId) closeStops();
              onEdit?.(item.id);
            }}
          >
            {content}
          </button>
        ) : (
          <div className="ag-chip-title" data-hint={stayAction}>
            {stayAction && <span className="ag-sr">{stayAction}</span>}
            {content}
            {description && <span className="ag-sr">{description}</span>}
          </div>
        )}
      </div>
    );
  }

  function visitCard(span: Positioned, baseline: number, container?: "region") {
    const { item, start } = span;
    const end = preview?.id === item.id ? preview.end : span.end;
    const Icon = itemIcon(item.category, item.subcategory);
    const landing = span.endpoint === "arrival";
    const time =
      landing && item.arrival ? formatTime(localEndpoint(item.arrival).time) : rangeLabel(start, end);
    const cardZone = landing ? item.arrival?.zone : item.agendaZone;
    const beforeLanding =
      landing && item.landing
        ? zoneAtInstant(trip.timeZone, landings, new Date(Date.parse(item.landing.instant) - 1).toISOString())
        : undefined;
    const clockChange =
      beforeLanding && beforeLanding !== cardZone
        ? `Clock changes from ${zoneName(beforeLanding)} to ${zoneName(cardZone!)}`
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
    const mismatch = !!item.mismatchedBookings?.[0]?.ticketTime;
    const bookingLabel = visitBookingLabel(item);
    const people = interest?.get(item.activityId ?? "")?.map((person) => person.name) ?? [];
    const leg =
      span.legSegment && item.departure && item.arrival
        ? {
            route: item.route ? location : title,
            departure: endpointLabel(item.departure),
            arrival: endpointLabel(item.arrival),
            clocks: `${formatTime(localEndpoint(item.departure).time)} → ${formatTime(localEndpoint(item.arrival).time)}`,
            duration: elapsedTime(item.departure, item.arrival),
            differentClocks:
              item.departure.zone !== item.arrival.zone ||
              localEndpoint(item.departure).date !== localEndpoint(item.arrival).date,
          }
        : undefined;
    const participants =
      (item.pathId || item.unusualAttendance) && item.attendeeIds?.length && onEdit
        ? travelerNames(trip, item.attendeeIds, selfId, labels)
        : undefined;
    const label = [
      title,
      categoryNames[item.category],
      participants,
      time,
      location,
      leg && `Departs ${leg.departure}, arrives ${leg.arrival}, ${leg.duration}`,
      decision,
      bookingLabel,
      span.endpoint,
      landings.length > 0 && cardZone && zoneName(cardZone),
      clockChange,
      item.conflict && "Time conflict",
      item.unusualAttendance && item.attendeeIds?.length && item.attendeeIds.length + " attending",
      item.crossing && "Crosses separate plans",
      cards.style === "Custom" && cards.interest && people.length > 0 && "Interested: " + people.join(", "),
    ]
      .filter(Boolean)
      .join(", ");
    const cardStyle = container
      ? placement({ ...span, end }, baseline, 0, 2, 0)
      : placement({ ...span, end }, baseline, cardMinimum(span));
    const content = leg ? (
      <>
        <CardMarks
          booking={bookingLabel}
          mismatch={mismatch}
          conflict={item.conflict}
          attending={item.unusualAttendance ? item.attendeeIds?.length : undefined}
        />
        {(span.endpoint || span.legSegment === "middle") && (
          <span className="ag-event-meta">
            {span.endpoint === "departure"
              ? "Departs " + item.route?.from
              : landing
                ? (item.landing ? "Lands at " : "Arrives at ") + item.route?.to
                : "In transit"}
          </span>
        )}
        <span className="ag-event-name ag-activity-title">
          <Icon size={14} aria-hidden="true" />
          <span data-name>{leg.route}</span>
        </span>
        <span className="ag-leg-times">
          {leg.clocks}
          <span>{leg.duration}</span>
        </span>
        {leg.differentClocks && (list || end - start >= 80) && (
          <span className="ag-leg-endpoints">
            Departs · {leg.departure}
            <br />
            Arrives · {leg.arrival}
          </span>
        )}
        {!list && landing && span.legSegment === "last" && (
          <span className="ag-landing-time" aria-hidden="true">
            {item.route?.to} · {formatTime(localEndpoint(item.arrival!).time)}
          </span>
        )}
      </>
    ) : (
      <CardContent
        settings={cards}
        icon={Icon}
        title={title}
        time={time}
        participants={participants}
        category={item.tags?.join(", ") || categoryNames[item.category]}
        duration={durationLabel(end - start)}
        location={location || item.region}
        attending={item.unusualAttendance ? item.attendeeIds?.length : undefined}
        conflict={item.conflict || item.crossing}
        decision={decision}
        booking={bookingLabel}
        mismatch={mismatch}
        people={people}
      />
    );
    return (
      <article
        key={item.id + (span.legSegment ?? "")}
        data-ag-entry={item.id}
        className={`ag-event ag-${item.category}${leg ? " ag-leg" : ""}${container === "region" ? " ag-region-visit" : ""}`}
        data-minute={start}
        data-leg-segment={span.legSegment}
        data-style={cards.style}
        style={{ ...(list ? {} : cardStyle), ...itemColor(item) }}
        data-moving={!!container && !list && dropTarget?.sourceId === item.id}
        {...(!leg || span.legSegment === "first" || span.legSegment === "only" ? dragProps(item) : {})}
      >
        {canEdit ? (
          <button
            type="button"
            className="ag-event-title"
            aria-label={label}
            {...pick(item.id)}
            onClick={() => onEdit?.(item.id)}
          >
            {content}
          </button>
        ) : (
          <div
            className="ag-event-title"
            tabIndex={container && !list ? 0 : undefined}
            role="group"
            aria-label={label}
          >
            {content}
            {item.conflict && <span className="ag-sr">Time conflict</span>}
          </div>
        )}
        {container && !list && (
          <span className="ag-visit-focus">
            {title} · {time}
          </span>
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
    const suggestions = items.filter((entry) => entry.blockId === item.id && !entry.time);
    const expanded = openRegion === item.id;
    const showSuggestions = suggestions.length > 0 || showAdd || canMove;
    const summaryId = `ag-region-${item.id}`;
    const label = [title, "Region", rangeLabel(start, end), item.conflict && "Time conflict"]
      .filter(Boolean)
      .join(", ");
    const dropInRegion = (event: DragEvent) => {
      const column = event.currentTarget.closest("[data-ag-day]");
      const minute = column ? timeAtDrag(event, column) : start;
      return { day, minute, blockId: item.id };
    };
    const style = placement({ ...span, end }, from * 60, layout.height, 4, 0);
    const childStarts = layout.visits
      .filter((visit) => !dropTarget || visit.item.id !== dropTarget.sourceId)
      .map((visit) => visit.start);
    if (dropTarget?.blockId === item.id && dropTarget.minute !== undefined)
      childStarts.push(dropTarget.minute);
    const content = (
      <>
        {item.conflict && (
          <span className="ag-event-meta">
            <TriangleAlert size={14} className="ag-conflict" aria-hidden="true" />
          </span>
        )}
        <span className="ag-event-name ag-activity-title">
          <Backpack size={14} aria-hidden="true" />
          <span>{title}</span>
        </span>
        <span className="ag-event-time">{rangeLabel(start, end)}</span>
      </>
    );
    const visits = layout.visits.map((visit) => visitCard(visit, start, "region"));
    const header = (
      <div className="ag-region-header" {...(!list ? dragProps(item) : {})}>
        {canEdit ? (
          <button
            type="button"
            className="ag-event-title"
            aria-label={label}
            {...pick(item.id)}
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
              aria-label={`${expanded ? "Hide" : "Show"} suggestions for ${title}`}
              data-hint="Possible stops"
              onClick={() => setOpenRegion(expanded ? null : item.id)}
            >
              <List size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    );
    return (
      <article
        key={item.id}
        data-ag-entry={item.id}
        data-minute={start}
        className={`ag-region${expanded ? " ag-expanded" : ""}${dropTarget?.blockId === item.id ? " ag-over" : ""}`}
        style={list ? undefined : style}
        {...(list ? dragProps(item) : {})}
        onDragOver={(event) => allowDrop(event, dropInRegion(event))}
        onDrop={(event) => drop(event, dropInRegion(event))}
      >
        {list ? (
          header
        ) : (
          <OutingHeader
            title={title}
            expanded={expanded}
            dragging={!!dropTarget}
            space={((Math.min(...childStarts) - start) / 60) * hourHeight}
            height={Number(style.height)}
            canMove={canMove}
            drag={dragProps(item)}
            onTouchMove={(x, y, offset, commit) => {
              const column = document.elementFromPoint(x, y)?.closest<HTMLElement>(".ag-column");
              const day = column?.dataset.agDay;
              if (!column || !day || day < trip.startDate || day > trip.endDate) {
                setDropTarget(null);
                return;
              }
              const minute = timeAtY(column, y - offset);
              setDropTarget(commit ? null : { day, minute, sourceId: item.id });
              if (commit) onMove?.(item.id, day, minuteTime(minute));
            }}
            onCancelDrag={() => setDropTarget(null)}
          >
            {header}
          </OutingHeader>
        )}
        {list ? visits : <div className="ag-outing-visits">{visits}</div>}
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
              <button type="button" aria-label="Close possible stops" onClick={closeStops}>
                <X size={16} />
              </button>
            </div>
            {suggestions.map((suggestion) => compactItem(suggestion))}
            {showAdd && (
              <button
                type="button"
                className="ag-empty"
                disabled={!canAdd}
                onClick={() => {
                  closeStops();
                  onAdd?.(day, undefined, undefined, item.id);
                }}
              >
                <Plus size={14} aria-hidden="true" /> Add suggestion
              </button>
            )}
          </div>
        )}
      </article>
    );
  }

  function planHeader(span: SplitSpan, pinned = false) {
    const { split, start, end, header } = span;
    const path = pathFor(split, travelerId ?? "") ?? split.paths[0];
    const names = overview
      ? "Separate plans"
      : travelerNames(trip, path.travelerIds, selfId, labels) || path.name;
    const finish = preview?.id === split.id && span.last ? preview.end : end;
    const clock = clockFields(split.time);
    const duration = span.last
      ? rangeLabel(start, finish)
      : "until " + formatDate(localEndpoint(split.time.end).date) + " · " + formatTime(clock.endTime);
    const label = names + " · " + duration;
    const short = span.last
      ? "until " + clockLabel(finish).replace(":00", "")
      : "until " + formatDate(localEndpoint(split.time.end).date);
    const compact =
      !overview && path.travelerIds.length > 2
        ? travelerNames(trip, path.travelerIds.slice(0, 1), selfId, labels) +
          " +" +
          (path.travelerIds.length - 1)
        : names;
    const content = (
      <>
        <span>{list ? names : compact}</span>
        <span>{list ? duration : short}</span>
      </>
    );
    return (
      <div
        key={split.id}
        className="ag-plan-header"
        data-ag-entry={split.id}
        data-minute={start}
        style={list || pinned ? undefined : { top: (header! / 60 - from) * hourHeight }}
      >
        {onPublicGroup ? (
          <>
            <select
              aria-label={"View plan on " + span.day}
              value={publicGroups?.[split.id] ?? 0}
              onChange={(e) => onPublicGroup(split.id, Number(e.target.value))}
            >
              {split.paths.map((p, i) => (
                <option key={i} value={i}>
                  {p.name}
                </option>
              ))}
            </select>
            <span>{list ? duration : short}</span>
          </>
        ) : !readOnly && onEditSplit ? (
          <button
            type="button"
            aria-label={"Separate plans for " + label}
            {...pick(split.id)}
            onClick={() => onEditSplit(split.id)}
          >
            {content}
            <ChevronDown size={14} />
          </button>
        ) : (
          <div>{content}</div>
        )}
      </div>
    );
  }

  function opening(day: string, gap: Gap, separate = false) {
    const { start, end, before, after } = gap;
    const editable = (list ? showAdd : canAdd) && day >= trip.startDate && day <= trip.endDate;
    if (!list && !editable) return null;
    const minutes = end - start;
    const duration = durationLabel(minutes);
    const short = minutes < 15;
    const label = separate ? "" : openLabel(gap);
    const content = list ? label || duration + " gap" : duration + " · Add activity";
    return (
      <div
        key={"gap" + start}
        className="ag-gap"
        data-separate={separate}
        data-minute={start}
        data-short={short}
        onPointerMove={
          list
            ? undefined
            : (event) => {
                const target = event.currentTarget;
                target.style.setProperty(
                  "--ag-pointer",
                  event.clientY - target.getBoundingClientRect().top + "px",
                );
              }
        }
        onPointerLeave={(event) => event.currentTarget.style.removeProperty("--ag-pointer")}
        style={
          list
            ? undefined
            : {
                top: (start / 60 - from) * hourHeight,
                height: (minutes / 60) * hourHeight,
              }
        }
      >
        {editable ? (
          <>
            <button
              type="button"
              className="ag-add-gap"
              disabled={!canAdd}
              aria-label={`Add activity on ${day} at ${clockLabel(start)} · ${duration} gap`}
              onClick={(e) => {
                if (dismissOnGridClick.current) return;
                const column = e.currentTarget.closest("[data-ag-day]");
                const at =
                  list || !e.detail || !column || (minutes / 60) * hourHeight < 24
                    ? start
                    : Math.max(start, Math.min(end - 1, timeAtY(column, e.clientY)));
                onAdd?.(day, minuteTime(at));
              }}
            >
              <span>{content}</span>
            </button>
            {before && after && onTransport && (
              <button
                type="button"
                className="ag-transport-gap"
                disabled={!canAdd}
                aria-label={`Add transport on ${day} at ${clockLabel(start)}`}
                onClick={() =>
                  onTransport(day, minuteTime(start), gapLocation(before, "to"), gapLocation(after, "from"))
                }
              >
                <TrainFront size={14} />
                <span>Add transport</span>
              </button>
            )}
          </>
        ) : (
          <span>{content}</span>
        )}
      </div>
    );
  }

  const dayButtons = (
    <>
      <button
        type="button"
        aria-label="Previous day"
        data-hint="Previous day"
        onClick={() => page(-1)}
        disabled={!scrollLimits.left}
      >
        <ChevronLeft size={16} />
      </button>
      <button
        type="button"
        aria-label="Next day"
        data-hint="Next day"
        onClick={() => page(1)}
        disabled={!scrollLimits.right}
      >
        <ChevronRight size={16} />
      </button>
    </>
  );

  return (
    <section
      ref={board}
      className={`ag-board${list ? " ag-list" : ""}`}
      data-density={settings.days}
      data-overview={overview}
      aria-label={`${trip.title} daily agenda`}
      aria-busy={saving || undefined}
    >
      <div
        className="ag-scroll"
        ref={scrollRef}
        inert={saving}
        onScroll={(event) => {
          const box = event.currentTarget;
          if (list) previous.current.listTop = box.scrollTop;
          else previous.current.gridTop = box.scrollTop;
          if (!onVisibleDay || Math.abs(box.scrollLeft - horizontalPosition.current) < 1) return;
          horizontalPosition.current = box.scrollLeft;
          firstDay.current = nearestDay(box);
          if (firstDay.current) onVisibleDay(firstDay.current);
        }}
        onScrollEnd={() => (paging.current = undefined)}
        onWheel={() => (paging.current = undefined)}
        onPointerDown={(event) => {
          if (!(event.target as Element).closest(".ag-pager")) paging.current = undefined;
        }}
        onClickCapture={rememberClickedDay}
        tabIndex={0}
        aria-label="Scroll through trip days and hours"
        onDragEnterCapture={scrollWhileDragging}
        onDragOverCapture={scrollWhileDragging}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            stopEdgeScroll();
            setDropTarget(null);
          }
        }}
      >
        <div
          className="ag-surface"
          style={
            {
              "--ag-hour": hourHeight + "px",
              "--ag-days": settings.days === "Auto" ? 5 : Number(settings.days),
              "--ag-columns": widths.map((width) => `minmax(${width}, 1fr)`).join(" "),
              "--ag-grid-min": `calc(var(--ag-gutter) + ${widths.join(" + ")})`,
            } as CSSProperties
          }
        >
          <div className="ag-pinned" ref={pinned}>
            <div className="ag-row ag-head">
              <div className="ag-gutter ag-pager">{dayButtons}</div>
              {days.map((day) => (
                <div className="ag-day-head" data-ag-header={day} data-working={focusDay === day} key={day}>
                  <div className="ag-day-label" aria-current={now?.day === day ? "date" : undefined}>
                    <span className="ag-date">{Number(day.slice(-2))}</span>
                    <div className="ag-weekday">
                      {formatDate(day, { weekday: "short" })}
                      {severalMonths && " · " + formatDate(day, { month: "short" })}
                      {onEdit && now?.day !== day && places.has(day) && (
                        <DayPlaces
                          day={day}
                          plans={places.get(day)!}
                          edit={canEdit && !selecting ? onEdit : undefined}
                        />
                      )}
                      {now?.day === day && (
                        <strong className="ag-today-clock">
                          <span>Today · </span>
                          {formatTime(now.time)}
                        </strong>
                      )}
                    </div>
                  </div>
                  {showAdd && day >= trip.startDate && day <= trip.endDate && (
                    <button
                      type="button"
                      className="ag-add"
                      disabled={!canAdd}
                      aria-label={`Add an activity on ${day}`}
                      data-hint="Add activity"
                      onClick={() => onAdd?.(day)}
                    >
                      <Plus size={16} />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {!list && dayAgenda.some((d) => d.windows.some((w) => w.header === undefined)) && (
              <div className="ag-row ag-pinned-plans">
                <div className="ag-gutter" />
                {dayAgenda.map((d) => (
                  <div key={d.day}>
                    {d.windows.filter((w) => w.header === undefined).map((w) => planHeader(w, true))}
                  </div>
                ))}
              </div>
            )}
            <div className="ag-row ag-strip ag-stays">
              <div className="ag-gutter ag-label">
                <BedDouble size={16} aria-hidden="true" />
                <span>Stay</span>
              </div>
              {days.map((day) => {
                const night = overnights.get(day);
                const checkouts = stays.filter((stay) => !stay.comparing && stay.endDate === day);
                const checkins = stays.filter((stay) => !stay.comparing && stay.date === day);
                const ongoing = stays.filter(
                  (stay) =>
                    stay.date &&
                    stay.endDate &&
                    (stay.date < day || (stay.comparing && stay.date === day)) &&
                    day < stay.endDate,
                );
                const hasTransition = checkouts.length > 0 || checkins.length > 0;
                const hasOngoing = ongoing.length > 0;
                return (
                  <div
                    key={day}
                    className={`ag-strip-cell ag-stay-cell${hasTransition && hasOngoing ? " ag-stay-mixed" : ""}`}
                    data-ag-overnight={day}
                    data-drop={dropTarget?.strip === "stay" && dropTarget.day === day}
                    onDragOver={(event) => allowDrop(event, { day, strip: "stay" })}
                    onDrop={(event) => drop(event, { day, strip: "stay" })}
                  >
                    {checkouts.length > 0 && (
                      <div className="ag-stay-group ag-stay-checkout">
                        {checkouts.map((stay) => compactItem(stay, day, "Check out"))}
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
                    {!checkins.length && !hasOngoing && night && day >= trip.startDate && (
                      <div
                        className={"ag-stay-group " + (hasTransition ? "ag-stay-checkin" : "ag-stay-ongoing")}
                      >
                        {showAdd ? (
                          <button
                            className="ag-empty"
                            type="button"
                            disabled={!canAdd}
                            onClick={() => onAdd?.(day, undefined, "hotel")}
                          >
                            {night.status === "Needs accommodation" ? (
                              <>
                                <Plus size={14} aria-hidden="true" /> Add stay
                              </>
                            ) : (
                              stayWord(night.status)
                            )}
                          </button>
                        ) : (
                          <span className="ag-dash">
                            {night.status === "Needs accommodation" ? "—" : stayWord(night.status)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          {landings.length > 0 && (
            <div className="ag-row ag-strip ag-clocks" aria-label="Itinerary clock changes">
              <div className="ag-gutter ag-label">
                <Clock3 size={16} />
                <span>Clock</span>
              </div>
              {days.map((day) => {
                const changes = landings.filter((end) => localEndpoint(end).date === day);
                return (
                  <div className="ag-strip-cell ag-clock-changes" key={day}>
                    {changes.map((end, index) => {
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
                            ? zoneName(end.zone)
                            : zonePlace(before) + " → " + zoneName(end.zone)}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}
          {hasFlexible && (
            <div className="ag-row ag-strip ag-anytime">
              <div className="ag-gutter ag-label">
                {onAnytime ? (
                  <button type="button" aria-expanded={settings.anytime} onClick={onAnytime}>
                    <ChevronDown size={14} /> Anytime
                  </button>
                ) : (
                  "Anytime"
                )}
              </div>
              {days.map((day) => (
                <div
                  key={day}
                  className="ag-strip-cell"
                  onDragOver={(event) => allowDrop(event, { day, strip: "idea" })}
                  onDrop={(event) => drop(event, { day, strip: "idea" })}
                >
                  {settings.anytime ? (
                    items
                      .filter((item) => item.date === day && !item.blockId && item.kind === "idea")
                      .map((idea) => compactItem(idea))
                  ) : (
                    <span className="ag-count">
                      {items.filter((item) => item.date === day && !item.blockId && item.kind === "idea")
                        .length || ""}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
          <div
            className="ag-row ag-timeline"
            style={list ? undefined : { height: hours.length * hourHeight }}
          >
            <div className="ag-gutter ag-axis">
              {!list &&
                hours.map((hour) => (
                  <div className="ag-tick" key={hour} data-skip={hourHeight < 15 && hour % 2 === 1}>
                    {formatTime(minuteTime(hour * 60)).replace(":00", "")}
                    {hour === 24 && <small> +1 day</small>}
                  </div>
                ))}
            </div>
            {dayAgenda.map(({ day, regions, visible, windows: periods }) => {
              const gaps = dayGaps(visible, planningStart, planningEnd, periods);
              const rows = [...visible, ...gaps].sort((a, b) => a.start - b.start);
              const current = today !== undefined && now?.day === day ? today : undefined;
              const nowLine = current !== undefined && (
                <div
                  className="ag-now"
                  role="time"
                  style={list ? undefined : { top: (current / 60 - from) * hourHeight }}
                >
                  <span className={list ? undefined : "ag-sr"}>Now · {clockLabel(current)}</span>
                </div>
              );
              const active =
                list && current !== undefined ? rows.find((row) => row.end > current) : undefined;
              const resizing =
                preview &&
                (timed.find((span) => span.item.id === preview.id)?.item.date === day ||
                  periods.some((span) => span.last && span.split.id === preview.id));
              const proposed = resizing
                ? preview.end
                : dropTarget?.day === day
                  ? dropTarget.minute
                  : undefined;
              return (
                <div
                  key={day}
                  data-ag-day={day}
                  className={`ag-column${dropTarget?.day === day ? " ag-over" : ""}`}
                  onDragOver={(event) => {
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
                        (event.target instanceof Element && event.target.closest(".ag-gap"))),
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
                        minuteTime(list ? planningStart : timeAtY(event.currentTarget, event.clientY)),
                      );
                  }}
                >
                  {!list &&
                    periods.map((w) => (
                      <Fragment key={w.split.id}>
                        <div
                          className="ag-plan-tint"
                          style={{
                            top: (w.start / 60 - from) * hourHeight,
                            height:
                              (((preview?.id === w.split.id && w.last ? preview.end : w.end) - w.start) /
                                60) *
                              hourHeight,
                          }}
                        >
                          {w.last && !selecting && !readOnly && onResizeSplit && resizeHandle(w)}
                        </div>
                        {w.header !== undefined && planHeader(w)}
                      </Fragment>
                    ))}
                  {proposed !== undefined && feedback && (
                    <div
                      className="ag-proposal"
                      ref={proposal}
                      data-conflict={feedback.conflict}
                      style={list ? undefined : { top: (proposed / 60 - from) * hourHeight }}
                    >
                      <div className="ag-drop-line">
                        <span>{clockLabel(proposed)}</span>
                      </div>
                      <div className="ag-feedback" role="status">
                        <b>{feedback.range}</b> {feedback.booked && "Booked · "}
                        {feedback.status}
                      </div>
                    </div>
                  )}
                  {rows.map((span, index) => {
                    const region = "item" in span && regions.get(span.item.id);
                    const key = "item" in span ? span.item.id + (span.legSegment ?? "") : "gap" + span.start;
                    return (
                      <Fragment key={key}>
                        {list &&
                          periods
                            .filter(
                              (w) => w.start <= span.start && (!index || w.start > rows[index - 1].start),
                            )
                            .map((w) => planHeader(w))}
                        {active === span && nowLine}
                        {"item" in span
                          ? region
                            ? regionCard(span, region)
                            : visitCard(span, from * 60)
                          : opening(
                              day,
                              span,
                              periods.some((w) => span.start >= w.start && span.end <= w.end),
                            )}
                      </Fragment>
                    );
                  })}
                  {list &&
                    periods.filter((w) => w.start > (rows.at(-1)?.start ?? -1)).map((w) => planHeader(w))}
                  {!active && nowLine}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      {cardName}
    </section>
  );
}
