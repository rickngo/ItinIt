import { type ReactNode, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import {
  daysBetween,
  formatDate,
  type HotelStay,
  stayOptions,
  stayStatus,
  staysFor,
  type Trip,
} from "@/lib/model";
import { coverage, type Dates, stayWord } from "@/lib/accommodation";
import { CollectionHeading } from "../ui/CollectionHeading";
import { usePhone } from "../ui/useMedia";
import { type Night, NightCell, type NightDrag } from "./NightCell";
import { CheckOuts, stayTitle } from "./NightCopy";
import { StayRows } from "./StayRows";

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

export function Accommodation({
  trip,
  person,
  profiles,
  workingDay,
  disabled,
  selected,
  onEdit,
  onDates,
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
  onEdit: (id: string) => void;
  /** Moves a stay, or its first or last night. */
  onDates: (id: string, dates: Dates) => void;
  onAdd: (day: string, property?: string) => void;
  onDeparture: () => void;
  comparisonRef: (node: HTMLDivElement | null) => void;
}) {
  const nights = useMemo(() => coverage(trip, person), [trip, person]);
  const checkOuts = (day: string) =>
    staysFor(trip, person)
      .filter((s) => !s.comparing && s.checkOut === day)
      .map((s) => stayTitle(trip, s).title ?? "");
  const phone = usePhone();
  const strip = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState(7);
  useLayoutEffect(() => {
    if (!strip.current) return;
    const element = strip.current;
    function measure() {
      const width = element.clientWidth;
      // A night narrower than this breaks words apart.
      if (width) setColumns(Math.max(1, Math.min(7, Math.floor(width / 104))));
    }
    // Settle the new week layout before returning focus from a closing editor.
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [selected, phone]);
  const nightsByDay = new Map(nights.map((n) => [n.day, n]));
  const [lastGap, setLastGap] = useState("");
  const gaps = nights.filter((n) => n.status === "Needs accommodation");
  const next = gaps.find((n) => n.day > lastGap) ?? gaps[0];
  // The last day has no night of its own, but it is when people check out.
  const departure = !!nights.length && nights.at(-1)?.day !== trip.endDate;
  const length = nights.length + Number(departure);
  const width = Math.min(length, columns);
  const [target, setTarget] = useState("");
  const drag = useRef<NightDrag | null>(null);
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
      {phone ? (
        <StayRows {...{ trip, nights, selected, disabled, onAdd, onEdit }} />
      ) : (
        <div ref={strip} className="night-strip" aria-label="Nights" role="group">
          {Array.from({ length: Math.ceil(length / columns) }, (_, i) => {
            const week = nights.slice(i * columns, (i + 1) * columns);
            return (
              <ol key={i} style={{ gridTemplateColumns: "repeat(" + width + ", minmax(0, 1fr))" }}>
                {segments(week).map(({ column, dates, stay }) => {
                  const night = week[column]!;
                  const status = stay ? stayStatus(stay) : night.status;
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
                        {dates.map((day) => (
                          <NightCell
                            key={day}
                            day={day}
                            night={nightsByDay.get(day)!}
                            stay={stay}
                            checkOuts={stay && stay !== nightsByDay.get(day)?.stays[0] ? [] : checkOuts(day)}
                            trip={trip}
                            disabled={disabled}
                            dragRef={drag}
                            target={target}
                            setTarget={setTarget}
                            onAdd={onAdd}
                            onEdit={onEdit}
                            onDates={onDates}
                          />
                        ))}
                      </div>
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
                        <CheckOuts names={checkOuts(trip.endDate)} />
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
      )}
      <div ref={comparisonRef} />
    </section>
  );
}
