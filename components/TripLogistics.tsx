import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CalendarDays, ChevronRight, Columns2, GripVertical, Moon, Plus, TrainFront } from "lucide-react";
import { BookingMark } from "./BookingMark";
import { CollectionHeading } from "./CollectionHeading";
import {
  addDays,
  formatDate,
  stayOptions,
  stayStatus,
  differentStayDates,
  daysBetween,
  type Trip,
  type HotelStay,
} from "@/lib/model";
import {
  stayWord,
  coverage,
  dateRange,
  nightCount,
  nightsLabel,
  quoteAmounts,
  sameDates,
  type Dates,
} from "@/lib/accommodation";
import { ACTIVITY_DRAG_TYPE, draggedActivity } from "./agendaDrag";
import "./accommodation.css";

type Night = ReturnType<typeof coverage>[number];

// Each stay occupies a separate grid item, even when two reservations share
// a property. Overlapping items flow onto additional tracks within the week.
function segments(week: Night[]) {
  return week.flatMap<{ column: number; dates: string[]; stay?: HotelStay }>(({ day, stays }, column) => {
    if (!stays.length) return [{ column, dates: [day], stay: undefined }];
    return stays
      .filter((s) => !column || s.checkIn === day)
      .map((stay) => ({
        column,
        stay,
        dates: week.slice(column, column + daysBetween(day, stay.checkOut)).map((n) => n.day),
      }));
  });
}

function segmentStatus(stay: HotelStay, dates: string[]) {
  const status = stayStatus(stay);
  const count = nightCount(stay);
  if (count === dates.length) return stay.comparing ? status : status + " · " + nightsLabel(stay);
  const start = daysBetween(stay.checkIn, dates[0]) + 1;
  const range = dates.length === 1 ? "Night " + start : "Nights " + start + "–" + (start + dates.length - 1);
  return status + " · " + range + " of " + count;
}

export function Accommodation({
  trip,
  person,
  profiles,
  workingDay,
  disabled,
  selected,
  onEdit,
  onAdd,
  comparisonRef,
  onDeparture,
}: {
  trip: Trip;
  person: string;
  profiles: ReactNode;
  workingDay: string;
  disabled: boolean;
  selected?: string;
  onEdit: (id: string, dates?: Dates) => void;
  onAdd: (day: string, property?: string) => void;
  onDeparture: () => void;
  comparisonRef: (node: HTMLDivElement | null) => void;
}) {
  const nights = useMemo(() => coverage(trip, person), [trip, person]);
  const strip = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState(7);
  useLayoutEffect(() => {
    if (!strip.current) return;
    const element = strip.current;
    function measure() {
      const width = element.clientWidth;
      if (width) setColumns(width >= 680 ? 7 : Math.max(1, Math.floor(width / 110)));
    }
    // Settle the new week layout before returning focus from a closing editor.
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [selected]);
  const [lastGap, setLastGap] = useState("");
  const gaps = nights.filter((n) => n.status === "Needs accommodation");
  const next = gaps.find((n) => n.day > lastGap) ?? gaps[0];
  const departure = nights.length >= 7 && nights.at(-1)?.day !== trip.endDate;
  const length = nights.length + Number(departure);
  const width = Math.min(length, columns);
  const [target, setTarget] = useState("");
  const drag = useRef<{ stay: HotelStay; edge: "start" | "end" | "move"; day: string } | null>(null);
  const counts = new Map<string, number>();
  for (const { status } of nights) {
    const label = status.startsWith("Comparing") ? "comparing" : stayWord(status).toLowerCase();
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
  function renderDate(day: string, night: Night, stay?: HotelStay, name?: string) {
    const { override, leg } = night;
    const status = stay ? stayStatus(stay) : night.status;
    const gap = status === "Needs accommodation";
    const handle = (edge: "start" | "end") =>
      stay &&
      !disabled && (
        <span
          className={"night-handle " + edge}
          data-hint={edge === "start" ? "Change first night" : "Change last night"}
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData("text/plain", stay.id);
            drag.current = { stay, edge, day };
          }}
        >
          <GripVertical size={14} />
        </span>
      );
    return (
      <div
        key={day}
        data-night={day}
        data-target={target === day}
        onDragEnd={() => {
          drag.current = null;
          setTarget("");
        }}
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
          if (trip.activities.some((a) => a.id === hotel && a.kind === "hotel")) return onAdd(day, hotel);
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
        <button
          disabled={disabled}
          aria-label={
            stay ? (stay.comparing ? status : name) + " · " + formatDate(day) : "Add stay for " + day
          }
          aria-description={[formatDate(day), status, !stay && override?.reason, stay && dateRange(stay)]
            .filter(Boolean)
            .join(" · ")}
          onClick={() => (stay ? onEdit(stay.id) : onAdd(day))}
          draggable={!!stay && !disabled}
          onDragStart={(e) => {
            if (!stay) return;
            e.dataTransfer.setData("text/plain", stay.id);
            drag.current = { stay, edge: "move", day };
          }}
        >
          <time dateTime={day}>{formatDate(day, { weekday: "short", month: "short", day: "numeric" })}</time>
          {!stay && (
            <span className="night-copy">
              <b>{gap ? "Add stay" : stayWord(status)}</b>
              <span>
                {gap ? (
                  <Plus size={16} />
                ) : status === "In transit" ? (
                  <TrainFront size={16} />
                ) : (
                  <Moon size={16} />
                )}
                {gap
                  ? stayWord(status)
                  : override?.reason ||
                    (status === "In transit" && leg?.route
                      ? leg.route.from + " → " + leg.route.to
                      : "Change")}
              </span>
            </span>
          )}
        </button>
        {stay?.checkIn === day && handle("start")}
        {stay?.checkOut === addDays(day, 1) && handle("end")}
      </div>
    );
  }
  return (
    <section className="logistics accommodation">
      <CollectionHeading
        title="Stays"
        action="Add stay"
        disabled={disabled}
        onCreate={() => onAdd(workingDay)}
      >
        {profiles}
      </CollectionHeading>
      <div className="night-summary">
        {nights.length ? (
          <>
            <h3>
              {nights.length} {nights.length === 1 ? "night" : "nights"}
            </h3>
            <span>
              {["booked", "planned", "comparing", "in transit", "no stay needed", "no stay yet"]
                .filter((label) => counts.has(label))
                .map((label) => counts.get(label) + " " + label)
                .join(" · ")}
            </span>
          </>
        ) : (
          "No nights on this trip"
        )}
        {next && (
          <button
            className="outline-new gap-link"
            disabled={disabled}
            onClick={() => {
              setLastGap(next.day);
              onAdd(next.day);
            }}
          >
            <Plus size={16} /> {formatDate(next.day)}
            {gaps.length > 1 && (
              <span>
                {gaps.indexOf(next) + 1} of {gaps.length}
              </span>
            )}
            <ChevronRight size={14} />
          </button>
        )}
      </div>
      {!!deadlines.length && <div className="deadlines">Upcoming cancellation deadlines {deadlines}</div>}
      <div ref={strip} className="night-strip" aria-label="Nights" role="group">
        {Array.from({ length: Math.ceil(length / columns) }, (_, i) => {
          const week = nights.slice(i * columns, (i + 1) * columns);
          return (
            <ol key={i} style={{ gridTemplateColumns: "repeat(" + width + ", minmax(0, 1fr))" }}>
              {segments(week).map(({ column, dates, stay }) => {
                const night = week[column];
                const status = stay ? stayStatus(stay) : night.status;
                const property = stay && trip.activities.find((a) => a.id === stay.activityId);
                const options = stay && stayOptions(stay);
                const area = property && trip.regions.find((r) => r.id === property.regionId);
                const common =
                  stay?.comparing &&
                  options?.every(
                    (o) => trip.activities.find((a) => a.id === o.activityId)?.regionId === area?.id,
                  );
                const quote = options?.find((o) => o.activityId === stay?.activityId)?.quote;
                const Icon = stay?.comparing ? Columns2 : CalendarDays;
                return (
                  <li
                    key={stay?.id ?? night.day}
                    className="night-segment"
                    data-stay={stay?.id}
                    data-status={status}
                    data-selected={!!stay && selected === stay.id}
                    style={{ gridColumn: column + 1 + " / span " + dates.length }}
                  >
                    <div
                      className="night-cells"
                      style={{ gridTemplateColumns: "repeat(" + dates.length + ", minmax(0, 1fr))" }}
                    >
                      {dates.map((day) => renderDate(day, night, stay, property?.name))}
                    </div>
                    {stay && (
                      <div className="night-copy">
                        <b>
                          {stay.comparing ? (common && area?.name) || "Compare hotels" : property?.name}
                          {!stay.comparing && area && <small>{area.name}</small>}
                        </b>
                        <span>
                          {!stay.comparing && status === "Booked" ? (
                            <BookingMark mismatch={!!differentStayDates(stay)} />
                          ) : (
                            <Icon size={16} />
                          )}
                          {segmentStatus(stay, dates)}
                        </span>
                        {!stay.comparing && differentStayDates(stay) && (
                          <strong className="booking-warning">Check booking dates</strong>
                        )}
                        {!stay.comparing && quote && stay.checkIn === night.day && (
                          <span>
                            {quoteAmounts(quote, stay).total} total
                            {!sameDates(quote.dates, stay) && " · Review"}
                          </span>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
              {departure && (i + 1) * columns >= length && (
                <li className="night-segment departure" style={{ gridColumn: week.length + 1 }}>
                  <button onClick={onDeparture}>
                    <time dateTime={trip.endDate}>
                      {formatDate(trip.endDate, { weekday: "short", month: "short", day: "numeric" })}
                    </time>
                    <span className="night-copy">
                      <b>Departure</b>
                      <span>
                        Itinerary <ChevronRight size={14} />
                      </span>
                    </span>
                  </button>
                </li>
              )}
            </ol>
          );
        })}
      </div>
      <div ref={comparisonRef} />
    </section>
  );
}
