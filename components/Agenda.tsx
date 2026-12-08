"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type PointerEvent,
} from "react";
import {
  BedDouble,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  MapPin,
  Mountain,
  X,
  Plus,
  TriangleAlert,
} from "lucide-react";
import {
  agendaItems,
  addDays,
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
import { categoryColor, colorStyle, type Palette } from "./CategoryColors";
import {
  ACTIVITY_DRAG_TYPE,
  ENTRY_DRAG_TYPE,
  dragGrabOffset,
  getActivityGrabOffset,
} from "./agendaDrag";
import { itemIcon } from "./itemIcons";
import "./agenda.css";

export type AgendaProps = {
  trip: Trip;
  colors?: Palette;
  readOnly?: boolean;
  focusDay?: string;
  onEdit?: (id: string) => void;
  onAdd?: (
    day: string,
    time?: string,
    category?: Category,
    blockId?: string,
  ) => void;
  onMove?: (id: string, day: string, time?: string, blockId?: string) => void;
  onResize?: (id: string, endTime: string) => void;
};

const HOUR_HEIGHT = 68;
const REGION_HEADER_HEIGHT = 46;
const MIN_EVENT_HEIGHT = 38;
const categoryNames = {
  activity: "Activity",
  food: "Meal",
  hotel: "Stay",
  transport: "Transit",
};

type TimedItem = Item & { date: string; time: string };
type Span = { item: TimedItem; start: number; end: number };
type Positioned = Span & { lane: number; lanes: number };
type DropTarget = {
  day: string;
  minute?: number;
  blockId?: string;
  strip?: "stay" | "idea";
};
type Resize = {
  id: string;
  pointerId: number;
  start: number;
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

// Overlapping groups share a column while disjoint events use its full width.
function allocateLanes(spans: Span[], minMinutes: number): Positioned[] {
  const positioned: Positioned[] = [];
  let group: Positioned[] = [];
  let laneEnds: number[] = [];

  function finishGroup() {
    group.forEach((span) => {
      span.lanes = laneEnds.length;
    });
    positioned.push(...group);
    group = [];
    laneEnds = [];
  }

  for (const span of [...spans].sort(
    (a, b) => a.start - b.start || b.end - a.end,
  )) {
    if (laneEnds.length && span.start >= Math.max(...laneEnds)) finishGroup();
    let lane = laneEnds.findIndex((end) => end <= span.start);
    if (lane < 0) lane = laneEnds.length;
    laneEnds[lane] = Math.max(span.end, span.start + minMinutes);
    group.push({ ...span, lane, lanes: 1 });
  }
  finishGroup();
  return positioned;
}

function placement(
  span: Positioned,
  from: number,
  minHeight = MIN_EVENT_HEIGHT,
): CSSProperties {
  return {
    top: ((span.start - from) / 60) * HOUR_HEIGHT + 2,
    height: Math.max(
      minHeight,
      ((span.end - span.start) / 60) * HOUR_HEIGHT - 4,
    ),
    left: `calc(${(span.lane / span.lanes) * 100}% + 6px)`,
    width: `calc(${100 / span.lanes}% - 12px)`,
  };
}

export default function Agenda({
  trip,
  colors = {},
  readOnly = false,
  focusDay,
  onEdit,
  onAdd,
  onMove,
  onResize,
}: AgendaProps) {
  const days = tripDays(trip);
  const items = useMemo(() => agendaItems(trip), [trip]);
  const timed = items.filter(isTimed).map(getSpan);
  const from = Math.min(7, ...timed.map((span) => Math.floor(span.start / 60)));
  const until = Math.max(22, ...timed.map((span) => Math.ceil(span.end / 60)));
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
  const [preview, setPreview] = useState<{ id: string; end: number } | null>(
    null,
  );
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
    const observer = new ResizeObserver(update);
    observer.observe(box);
    update();
    box.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      box.removeEventListener("scroll", update);
    };
  }, [days.length]);

  useEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    const headers = Array.from(
      box.querySelectorAll<HTMLElement>("[data-ag-header]"),
    );
    const header = headers.find((node) => node.dataset.agHeader === focusDay);
    box.scrollLeft = header ? header.offsetLeft - headers[0].offsetLeft : 0;
  }, [focusDay, trip.id]);

  function page(direction: number) {
    const box = scrollRef.current;
    if (!box) return;
    const width =
      box.querySelector<HTMLElement>("[data-ag-header]")?.offsetWidth ?? 220;
    box.scrollBy({
      left: direction * width,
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

  function acceptsDrop(event: DragEvent, blockId?: string) {
    const source = dragEntryRef.current?.item;
    return (
      canMove &&
      (event.dataTransfer.types.includes(ACTIVITY_DRAG_TYPE) ||
        event.dataTransfer.types.includes(ENTRY_DRAG_TYPE)) &&
      !(blockId && source?.kind === "block")
    );
  }

  function allowDrop(event: DragEvent, target: DropTarget) {
    if (!acceptsDrop(event, target.blockId)) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = event.dataTransfer.types.includes(
      ACTIVITY_DRAG_TYPE,
    )
      ? "copy"
      : "move";
    setDropTarget((previous) =>
      previous?.day === target.day &&
      previous.minute === target.minute &&
      previous.blockId === target.blockId &&
      previous.strip === target.strip
        ? previous
        : target,
    );
  }

  function drop(event: DragEvent, target: DropTarget) {
    if (!acceptsDrop(event, target.blockId)) return;
    event.preventDefault();
    event.stopPropagation();
    setDropTarget(null);
    const id =
      event.dataTransfer.getData(ACTIVITY_DRAG_TYPE) ||
      event.dataTransfer.getData(ENTRY_DRAG_TYPE);
    if (!id) return;
    const entry = items.find((item) => item.id === id);
    const isStay = entry
      ? entry.kind === "stay"
      : trip.activities.some(
          (activity) => activity.id === id && activity.kind === "hotel",
        );
    if (
      (target.strip === "stay" && !isStay) ||
      (target.strip === "idea" && isStay) ||
      (target.blockId && isStay)
    )
      return;
    const originalNight = dragEntryRef.current?.night;
    const day =
      isStay && originalNight && entry?.date
        ? addDays(target.day, -daysBetween(entry.date, originalNight))
        : target.day;
    const blockId = target.blockId;
    const minute =
      target.minute ?? (entry?.time ? timeMinutes(entry.time) : undefined);
    onMove?.(
      id,
      day,
      minute === undefined ? undefined : minuteTime(minute),
      blockId,
    );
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
      : (dragEntryRef.current?.grabOffset ?? 0);
    return timeAtY(column, event.clientY - grabOffset);
  }

  function resizeTo(start: number, end: number) {
    return Math.min(47 * 60 + 59, Math.max(start + 1, end));
  }

  function beginResize(event: PointerEvent<HTMLButtonElement>, span: Span) {
    if (event.button !== 0) return;
    event.stopPropagation();
    resizedRef.current = false;
    resizeRef.current = {
      id: span.item.id,
      pointerId: event.pointerId,
      start: span.start,
      end: span.end,
      origin: event.clientY,
      moved: false,
    };
    setPreview({ id: span.item.id, end: span.end });
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function resizeEnd(event: PointerEvent<HTMLButtonElement>) {
    const current = resizeRef.current;
    if (!current || current.pointerId !== event.pointerId) return null;
    return resizeTo(
      current.start,
      current.end +
        Math.round(((event.clientY - current.origin) / HOUR_HEIGHT) * 4) * 15,
    );
  }

  function resizeHandle(span: Span) {
    const title = itemTitle(span.item);
    return (
      <button
        className="ag-resize"
        type="button"
        aria-label={`Resize ${title}`}
        title="Drag to change the end time"
        onDragStart={(event) => event.preventDefault()}
        onPointerDown={(event) => beginResize(event, span)}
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
            if (end !== current.end) onResize?.(span.item.id, minuteTime(end));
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
          if (!resizedRef.current) onEdit?.(span.item.id);
          resizedRef.current = false;
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
          event.preventDefault();
          const end = resizeTo(
            span.start,
            span.end + (event.key === "ArrowDown" ? 15 : -15),
          );
          if (end !== span.end) onResize?.(span.item.id, minuteTime(end));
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

  function compactItem(item: Item, night?: string) {
    const Icon = itemIcon(item.category, item.subcategory);
    const title = itemTitle(item);
    const label =
      item.kind === "idea" && item.blockId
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
        {...dragProps(item, night)}
      >
        {canEdit ? (
          <button
            type="button"
            className="ag-chip-title"
            onClick={() => {
              if (item.blockId && openRegion === item.blockId) closeStops();
              onEdit?.(item.id);
            }}
            title={`${label} · ${title}`}
          >
            {content}
          </button>
        ) : (
          <div className="ag-chip-title">{content}</div>
        )}
      </div>
    );
  }

  function visitCard(span: Positioned, baseline: number, inset = 0) {
    const { item, start } = span;
    const end = preview?.id === item.id ? preview.end : span.end;
    const Icon = itemIcon(item.category, item.subcategory);
    const time = rangeLabel(start, end);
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
    const label = [
      title,
      categoryNames[item.category],
      time,
      location,
      decision,
      bookingLabel,
      item.conflict && "Time conflict",
    ]
      .filter(Boolean)
      .join(", ");
    const cardStyle = placement({ ...span, end }, baseline);
    if (inset) {
      const width = (100 - inset) / span.lanes;
      cardStyle.left = `calc(${inset + span.lane * width}% + 3px)`;
      cardStyle.width = `calc(${width}% - 7px)`;
    }
    const content = (
      <>
        <span className="ag-event-meta">
          <Icon size={12} aria-hidden="true" />
          <span>{time}</span>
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
        <span className="ag-event-name">{item.route ? location : title}</span>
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
        key={item.id}
        data-ag-entry={item.id}
        className={`ag-event ag-${item.category}`}
        style={{ ...cardStyle, ...itemColor(item) }}
        title={label}
        {...dragProps(item)}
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
        {canResize && resizeHandle(span)}
      </article>
    );
  }

  function regionCard(span: Positioned, children: Span[]) {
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
    const overlapsHeader = (child: Span) =>
      ((child.start - start) / 60) * HOUR_HEIGHT < REGION_HEADER_HEIGHT;
    const childPlacement = allocateLanes(
      children,
      (MIN_EVENT_HEIGHT / HOUR_HEIGHT) * 60,
    );
    const hasHeaderOverlap = children.some(overlapsHeader);
    const bodyEnd = Math.max(end, ...children.map((child) => child.end));
    const style = placement(
      { ...span, end: bodyEnd },
      from * 60,
      REGION_HEADER_HEIGHT + 4,
    );
    const content = (
      <>
        <span className="ag-event-meta">
          <Mountain size={13} aria-hidden="true" />
          <span>{rangeLabel(start, end)}</span>
          {item.conflict && (
            <TriangleAlert
              size={12}
              className="ag-conflict"
              aria-hidden="true"
            />
          )}
        </span>
        <span className="ag-event-name">{title}</span>
      </>
    );
    return (
      <article
        key={item.id}
        data-ag-entry={item.id}
        className={`ag-region${expanded ? " ag-expanded" : ""}${hasHeaderOverlap ? " ag-region-inset" : ""}${dropTarget?.blockId === item.id ? " ag-over" : ""}`}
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
                aria-label={`${expanded ? "Hide" : "Show"} suggestions for ${title}`}
                title={`${suggestions.length} suggestions`}
                onClick={() => setOpenRegion(expanded ? null : item.id)}
              >
                <span>{suggestions.length}</span>
                <ChevronDown size={13} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
        {childPlacement.map((child) =>
          visitCard(child, start, overlapsHeader(child) ? 43 : 0),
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

  return (
    <section className="ag-board" aria-label={`${trip.title} daily agenda`}>
      <div
        className="ag-scroll"
        ref={scrollRef}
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
              "--ag-days": days.length,
              "--ag-hour": HOUR_HEIGHT + "px",
            } as CSSProperties
          }
        >
          <div className="ag-row ag-head">
            <div className="ag-gutter ag-pager">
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
                {canAdd && (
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

          <div className="ag-row ag-strip">
            <div className="ag-gutter ag-label">
              <BedDouble size={15} aria-hidden="true" />
              <span>Overnight</span>
            </div>
            {days.map((day) => {
              const stays = items.filter(
                (item) =>
                  item.kind === "stay" &&
                  item.date &&
                  item.endDate &&
                  item.date <= day &&
                  day < item.endDate,
              );
              return (
                <div
                  key={day}
                  className="ag-strip-cell"
                  onDragOver={(event) =>
                    allowDrop(event, { day, strip: "stay" })
                  }
                  onDrop={(event) => drop(event, { day, strip: "stay" })}
                >
                  {stays.map((stay) => compactItem(stay, day))}
                  {!stays.length &&
                    (canAdd ? (
                      <button
                        className="ag-empty"
                        type="button"
                        onClick={() => onAdd?.(day, undefined, "hotel")}
                      >
                        <Plus size={13} aria-hidden="true" /> Add stay
                      </button>
                    ) : (
                      <span className="ag-dash">—</span>
                    ))}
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
            {days.map((day) => {
              const dayItems = timed.filter((span) => span.item.date === day);
              const blocks = dayItems.filter(
                (span) => span.item.kind === "block",
              );
              const children = (span: Span) =>
                dayItems.filter(
                  (other) =>
                    other.item.blockId === span.item.id &&
                    other.start >= span.start &&
                    other.start < span.end,
                );
              const nested = new Set(
                blocks.flatMap((block) =>
                  children(block).map((span) => span.item.id),
                ),
              );
              const visible = allocateLanes(
                dayItems.filter((span) => !nested.has(span.item.id)),
                (MIN_EVENT_HEIGHT / HOUR_HEIGHT) * 60,
              );
              return (
                <div
                  key={day}
                  data-ag-day={day}
                  className={`ag-column${dropTarget?.day === day ? " ag-over" : ""}`}
                  onDragOver={(event) =>
                    allowDrop(event, {
                      day,
                      minute: timeAtDrag(event, event.currentTarget),
                    })
                  }
                  onDrop={(event) =>
                    drop(event, {
                      day,
                      minute: timeAtDrag(event, event.currentTarget),
                    })
                  }
                  onPointerDownCapture={(event) => {
                    dismissOnGridClick.current = Boolean(
                      openRegion && event.target === event.currentTarget,
                    );
                  }}
                  onClick={(event) => {
                    if (dismissOnGridClick.current) {
                      dismissOnGridClick.current = false;
                      return;
                    }
                    if (canAdd && event.target === event.currentTarget)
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
                  {visible.map((span) =>
                    span.item.kind === "block"
                      ? regionCard(span, children(span))
                      : visitCard(span, from * 60),
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
