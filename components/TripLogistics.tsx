import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { GripVertical, Plus } from "lucide-react";
import {
  addDays,
  formatDate,
  endpointLabel,
  elapsedTime,
  stayOptions,
  stayStatus,
  daysBetween,
  type Trip,
  type Item,
  type HotelStay,
} from "@/lib/model";
import { coverage, dateRange, nightCount, quoteAmounts, sameDates, type Dates } from "@/lib/accommodation";
import { ACTIVITY_DRAG_TYPE, draggedActivity } from "./agendaDrag";
import { itemIcon } from "./itemIcons";
import "./accommodation.css";

export function Accommodation({
  trip,
  person,
  profiles,
  workingDay,
  disabled,
  selected,
  editing,
  onEdit,
  onAdd,
  comparisonRef,
}: {
  trip: Trip;
  person: string;
  profiles: ReactNode;
  workingDay: string;
  disabled: boolean;
  selected?: string;
  editing?: boolean;
  onEdit: (id: string, dates?: Dates) => void;
  onAdd: (day: string, property?: string) => void;
  comparisonRef: (node: HTMLDivElement | null) => void;
}) {
  const nights = useMemo(() => coverage(trip, person), [trip, person]);
  const strip = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const list = strip.current;
    const current = list?.querySelector<HTMLElement>('[data-night="' + workingDay + '"]');
    if (
      list &&
      current &&
      (current.offsetLeft < list.scrollLeft ||
        current.offsetLeft + current.offsetWidth > list.scrollLeft + list.clientWidth)
    )
      list.scrollLeft = current.offsetLeft;
  }, [workingDay, person]);
  const [target, setTarget] = useState("");
  const drag = useRef<{ stay: HotelStay; edge: "start" | "end" | "move"; day: string } | null>(null);
  const counts = new Map<string, number>();
  for (const { status } of nights) {
    const label = status.startsWith("Comparing")
      ? "comparing"
      : status === "Needs accommodation"
        ? "missing"
        : status.toLowerCase();
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: trip.timeZone }).format(new Date());
  const visible = new Set(nights.flatMap((n) => n.stays));
  const deadlines = [...visible].flatMap((s) =>
    stayOptions(s).flatMap((o) => {
      if (!o.deadline || daysBetween(today, o.deadline) > 7 || o.deadline < today) return [];
      const hotel = trip.activities.find((a) => a.id === o.activityId)!;
      return (
        <button className="activity-link" key={s.id + o.activityId} onClick={() => onEdit(s.id)}>
          {hotel.name} · Cancel by {formatDate(o.deadline)}
          {o.deadline === today && " (today)"}
        </button>
      );
    }),
  );
  return (
    <section className="logistics accommodation">
      <header>
        <h2>Nightly stays</h2>
        <button className="primary" disabled={disabled} onClick={() => onAdd(workingDay)}>
          <Plus size={15} />
          Add stay
        </button>
        {profiles}
      </header>
      <p>
        {editing && "Saved coverage · "}
        {nights.length
          ? [
              nights.length + (nights.length === 1 ? " night" : " nights"),
              ...Array.from(counts, ([key, n]) => n + " " + key),
            ].join(" · ")
          : "No overnight stay expected for this day trip."}
      </p>
      {!!deadlines.length && <div className="deadlines">Upcoming cancellation deadlines {deadlines}</div>}
      {!!nights.length && (
        <ol ref={strip} className="night-strip" aria-label="Overnight coverage">
          {nights.map(({ day, stays, status, leg, override }) => (
            <li
              key={day}
              data-night={day}
              data-target={target === day}
              onDragOver={(e) => {
                if (disabled || (!drag.current && !draggedActivity())) return;
                e.preventDefault();
                setTarget(day);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setTarget("");
              }}
              onDrop={(e) => {
                e.preventDefault();
                setTarget("");
                if (disabled) return;
                const hotel = e.dataTransfer.getData(ACTIVITY_DRAG_TYPE);
                if (trip.activities.some((a) => a.id === hotel && a.kind === "hotel"))
                  return onAdd(day, hotel);
                if (!drag.current) return;
                const { stay, edge, day: source } = drag.current;
                const checkIn = addDays(stay.checkIn, daysBetween(source, day));
                const dates =
                  edge === "start"
                    ? { checkIn: day, checkOut: stay.checkOut }
                    : edge === "end"
                      ? { checkIn: stay.checkIn, checkOut: addDays(day, 1) }
                      : { checkIn, checkOut: addDays(checkIn, nightCount(stay)) };
                onEdit(stay.id, dates);
              }}
            >
              <time dateTime={day}>
                {formatDate(day, { weekday: "short", month: "short", day: "numeric" })}
              </time>
              {stays.map((s) => {
                const a = trip.activities.find((a) => a.id === s.activityId)!;
                const region = trip.regions.find((r) => r.id === a.regionId)?.name;
                const quote = stayOptions(s).find((o) => o.activityId === s.activityId)?.quote;
                const end = addDays(day, 1) === s.checkOut;
                const handle = (edge: "start" | "end") => (
                  <span
                    className={"night-handle " + edge}
                    title={edge === "start" ? "Drag to change first night" : "Drag to change last night"}
                    draggable={!disabled}
                    onDragStart={(e) => {
                      e.stopPropagation();
                      e.dataTransfer.setData("text/plain", s.id);
                      drag.current = { stay: s, edge, day };
                    }}
                  >
                    <GripVertical size={14} />
                  </span>
                );
                return (
                  <div
                    className="night-stay"
                    key={s.id}
                    data-status={stayStatus(s)}
                    data-selected={selected === s.id}
                    draggable={!disabled}
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", s.id);
                      drag.current = { stay: s, edge: "move", day };
                    }}
                    onDragEnd={() => {
                      drag.current = null;
                      setTarget("");
                    }}
                  >
                    {s.checkIn === day && handle("start")}
                    <button
                      disabled={disabled}
                      onClick={() => onEdit(s.id)}
                      aria-description={formatDate(day) + " · " + stayStatus(s)}
                      title={
                        (s.comparing ? stayStatus(s) : a.name) +
                        " · " +
                        dateRange(s) +
                        " · Edit dates or drag to move"
                      }
                    >
                      {!s.comparing && (
                        <>
                          <b>{a.name}</b>
                          {region && <span>{region}</span>}
                        </>
                      )}
                      <strong>{stayStatus(s)}</strong>
                      {!s.comparing && quote && s.checkIn === day && (
                        <small>
                          {quoteAmounts(quote, s).total} total{!sameDates(quote.dates, s) && " · Review"}
                        </small>
                      )}
                    </button>
                    {end && handle("end")}
                  </div>
                );
              })}
              {!stays.length && (
                <button
                  className="night-empty"
                  disabled={disabled}
                  aria-label={"Add stay for " + day}
                  aria-description={[status, override?.reason].filter(Boolean).join(" · ")}
                  onClick={() => onAdd(day)}
                >
                  <strong>{status}</strong>
                  <span>
                    {override?.reason ||
                      (status === "In transit" && leg?.route
                        ? leg.route.from + " → " + leg.route.to
                        : status === "Needs accommodation"
                          ? "+ Add stay"
                          : "Change")}
                  </span>
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
      <div ref={comparisonRef} />
    </section>
  );
}

export function transportLegs(entries: Item[]) {
  return entries
    .filter((i) => i.departure && i.arrival)
    .sort((a, b) => Date.parse(a.departure!.instant) - Date.parse(b.departure!.instant));
}

export function Transport({
  entries,
  onAdd,
  onEdit,
  disabled,
}: {
  entries: Item[];
  onAdd: () => void;
  onEdit: (id: string) => void;
  disabled: boolean;
}) {
  const legs = transportLegs(entries);
  return (
    <section className="logistics">
      <header>
        <div>
          <h2>Transport legs</h2>
          <p>
            {legs.length
              ? `${legs.length} scheduled ${legs.length === 1 ? "leg" : "legs"}`
              : "Add a leg to plan a departure and arrival."}
          </p>
        </div>
        <button className="primary" disabled={disabled} onClick={onAdd}>
          <Plus size={16} />
          Add leg
        </button>
      </header>
      {legs.length > 0 && (
        <ul className="leg-list">
          {legs.map((leg) => {
            const Icon = itemIcon(leg.category, leg.subcategory);
            return (
              <li key={leg.id}>
                <button disabled={disabled} onClick={() => onEdit(leg.id)}>
                  <span className="leg-icon">
                    <Icon size={18} />
                  </span>
                  <span>
                    <strong>{leg.route ? `${leg.route.from} → ${leg.route.to}` : leg.title}</strong>
                    <small>{leg.route ? leg.title : leg.location}</small>
                    <span className="leg-booking" data-booked={Boolean(leg.booked)}>
                      {leg.booked ? "Booked" : "Planned"}
                    </span>
                  </span>
                  <span className="leg-time">
                    <small>Departs · {endpointLabel(leg.departure!)}</small>
                    <small>Arrives · {endpointLabel(leg.arrival!)}</small>
                    <small>{elapsedTime(leg.departure!, leg.arrival!)}</small>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
