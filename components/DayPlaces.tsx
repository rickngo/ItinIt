import { clockLabel } from "./agendaLayout";
import { visitBookingLabel } from "./AgendaCard";
import { useTooltip } from "./useTooltip";
import { useId, useRef, useState, type PointerEvent } from "react";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import {
  localEndpoint,
  formatDate,
  timeMinutes,
  itemTitle,
  type Item,
} from "@/lib/model";

function undecided(item: Item) {
  return !!item.options?.length && !item.primaryOptionId;
}

export function dayPlaces(items: Item[]) {
  const byDay = new Map<string, Item[]>();
  for (const entry of items) {
    const item = entry.departure
      ? { ...entry, ...localEndpoint(entry.departure) }
      : entry;
    if (
      !item.date ||
      !(item.kind === "visit" || (item.kind === "idea" && !item.blockId))
    )
      continue;
    const rows = byDay.get(item.date) ?? [];
    rows.push(item);
    byDay.set(item.date, rows);
  }
  for (const rows of byDay.values()) {
    rows.sort(
      (a, b) =>
        (a.time ? timeMinutes(a.time) : Infinity) -
        (b.time ? timeMinutes(b.time) : Infinity),
    );
  }
  return byDay;
}

export function DayPlaces({
  day,
  plans,
  edit,
}: {
  day: string;
  plans: Item[];
  edit?: (id: string) => void;
}) {
  const id = useId();
  const popover = useRef<HTMLElement>(null);
  const anchor = useRef<HTMLElement>(null);
  const tooltip = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [hint, setHint] = useState(false);
  const areas = Array.from(
    new Set(
      plans
        .filter((item) => item.category !== "transport" && !undecided(item))
        .map((item) => item.region || item.location)
        .filter(Boolean),
    ),
  );
  const first = plans[0];
  const label = areas[0] || (!undecided(first) && first.location) || "Day plan";

  const names = areas.length ? areas : [label];
  useTooltip(anchor, tooltip, hint && !open, () => setHint(false), "over", names.join());
  // Only expand when the header leaves something out.
  function showHint() {
    const name = anchor.current?.querySelector("span");
    // Match the theme's place type, so the name stays still while it expands.
    if (anchor.current && tooltip.current) {
      const { fontFamily, fontSize, fontStyle, fontWeight } = getComputedStyle(anchor.current);
      Object.assign(tooltip.current.style, { fontFamily, fontSize, fontStyle, fontWeight });
    }
    setHint(names.length > 1 || (!!name && name.scrollWidth > name.clientWidth));
  }
  const hover = {
    onPointerEnter: (event: PointerEvent) => {
      if (event.pointerType !== "touch") showHint();
    },
    onPointerLeave: (event: PointerEvent) => {
      if (!event.currentTarget.matches(":focus-visible")) setHint(false);
    },
  };
  const list = (
    <div ref={tooltip} popover="manual" aria-hidden="true" className="interest-tooltip area-tooltip">
      <ul>{names.map((name) => <li key={name}>{name}</li>)}</ul>
    </div>
  );

  if (!edit) return (
    <>
      <span className="ag-place" ref={anchor} {...hover}><span>{label}</span></span>
      {list}
    </>
  );

  return (
    <>
      <button
        type="button"
        className="ag-place"
        ref={(element) => { anchor.current = element; }}
        {...hover}
        onFocus={(event) => {
          if (event.currentTarget.matches(":focus-visible")) showHint();
        }}
        onBlur={(event) => {
          if (!event.currentTarget.matches(":hover")) setHint(false);
        }}
        aria-label={
          "Explore " + formatDate(day) + " · " + (areas.join(", ") || label)
        }
        popoverTarget={id}
        onClick={(e) => {
          setHint(false);
          const { left, bottom } = e.currentTarget.getBoundingClientRect();
          const style = popover.current!.style;
          style.left =
            Math.max(12, Math.min(left - 10, window.innerWidth - 352)) + "px";
          style.top = bottom + 8 + "px";
          style.maxHeight =
            Math.max(96, window.innerHeight - bottom - 24) + "px";
        }}
      >
        <span>{label}</span>
        {areas.length > 1 && <small>+{areas.length - 1}</small>}
        <ChevronDown size={12} />
      </button>
      {list}
      <section
        ref={popover}
        popover="auto"
        id={id}
        className="day-places"
        aria-label={"Places on " + formatDate(day)}
        onToggle={(e) => setOpen(e.currentTarget.matches(":popover-open"))}
      >
        {open && (
          <>
            <h3>
              {formatDate(day, {
                weekday: "long",
                month: "long",
                day: "numeric",
              })}
            </h3>
            {plans.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  popover.current?.hidePopover();
                  edit(item.id);
                }}
              >
                <span>
                  {item.time ? clockLabel(timeMinutes(item.time)) : "Anytime"}
                </span>
                <span>
                  <b>{itemTitle(item)}</b>
                  <small>
                    {undecided(item)
                      ? "Undecided"
                      : item.location || item.region}
                  </small>
                  {item.booked && (
                    <small
                      className={
                        item.mismatchedBookings?.length
                          ? "booking-warning"
                          : undefined
                      }
                    >
                      {visitBookingLabel(item)}
                    </small>
                  )}
                </span>
                <ArrowUpRight size={15} />
              </button>
            ))}
          </>
        )}
      </section>
    </>
  );
}
