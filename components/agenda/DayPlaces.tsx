import { useId, useRef, useState } from "react";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import {
  areaLabel,
  type AgendaItem,
  formatDate,
  itemTitle,
  localEndpoint,
  type PlacedActivity,
  timeMinutes,
} from "@/lib/model";
import { useExpandingNames } from "../ui/ExpandingNames";
import { clockLabel } from "./agendaLayout";
import { visitBookingLabel } from "./AgendaCard";

function undecided(item: PlacedActivity) {
  return item.kind === "visit" && !!item.options?.length && !item.primaryOptionId;
}

export function dayPlaces(items: AgendaItem[]) {
  const byDay = new Map<string, PlacedActivity[]>();
  for (const entry of items) {
    if (entry.kind !== "visit" && (entry.kind !== "idea" || entry.blockId)) continue;
    const item =
      entry.kind === "visit" && entry.departure ? { ...entry, ...localEndpoint(entry.departure) } : entry;
    const rows = byDay.get(item.date) ?? [];
    rows.push(item);
    byDay.set(item.date, rows);
  }
  for (const rows of byDay.values()) {
    rows.sort(
      (a, b) => (a.time ? timeMinutes(a.time) : Infinity) - (b.time ? timeMinutes(b.time) : Infinity),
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
  plans: PlacedActivity[];
  edit?: (id: string) => void;
}) {
  const id = useId();
  const popover = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const areas = Array.from(
    new Set(
      plans
        .filter((item) => item.category !== "transport" && !undecided(item))
        .map((item) => item.region || item.location)
        .filter(Boolean),
    ),
  );
  const first = plans[0]!;
  const label = areas[0] || (!undecided(first) && first.location) || "Day plan";

  const names = areas.length ? areas : [label];
  const { anchor, expansion, close } = useExpandingNames(names, open);

  if (!edit)
    return (
      <>
        <span className="ag-place" {...anchor}>
          <span>{label}</span>
        </span>
        {expansion}
      </>
    );

  return (
    <>
      <button
        type="button"
        className="ag-place"
        {...anchor}
        aria-label={"Explore " + formatDate(day) + " · " + (areas.join(", ") || label)}
        popoverTarget={id}
        onClick={(e) => {
          close();
          const { left, bottom } = e.currentTarget.getBoundingClientRect();
          const style = popover.current!.style;
          style.left = Math.max(12, Math.min(left - 10, window.innerWidth - 352)) + "px";
          style.top = bottom + 8 + "px";
          style.maxHeight = Math.max(96, window.innerHeight - bottom - 24) + "px";
        }}
      >
        <span>{label}</span>
        {areas.length > 1 && <small>+{areas.length - 1}</small>}
        <ChevronDown size={14} />
      </button>
      {expansion}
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
                <span>{item.time ? clockLabel(timeMinutes(item.time)) : "Anytime"}</span>
                <span>
                  <b>{itemTitle(item)}</b>
                  <small>
                    {undecided(item)
                      ? "Undecided"
                      : item.category === "transport"
                        ? item.location
                        : areaLabel(item.region, item.subRegion)}
                  </small>
                  {item.kind === "visit" && item.booked && (
                    <small className={item.mismatchedBookings.length ? "booking-warning" : undefined}>
                      {visitBookingLabel(item)}
                    </small>
                  )}
                </span>
                <ArrowUpRight size={16} />
              </button>
            ))}
          </>
        )}
      </section>
    </>
  );
}
