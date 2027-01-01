import { useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import {
  type StayId,
  type TravelerId,
  type ActivityId,
  daysBetween,
  formatDate,
  type Stay,
  stayStatus,
  staysFor,
  type Trip,
} from "@/lib/model";
import type { Dates } from "@/lib/stays";
import { useColumns } from "../ui/hooks/useColumns";
import { type Night, NightCell, type NightDrag } from "./NightCell";
import { CheckOuts, stayTitle } from "./NightCopy";
import { sure } from "@/lib/sure";

export type NightsProps = {
  trip: Trip;
  nights: Night[];
  disabled: boolean;
  selected?: string;
  onEdit: (id: StayId) => void;
  onDates: (id: StayId, dates: Dates) => void;
  onAdd: (day: string, placeToStay?: ActivityId, guests?: TravelerId[]) => void;
  onDeparture: () => void;
};

/** What each night cell needs to drag a stay to other nights. */
export function useNightDrag() {
  const [target, setTarget] = useState("");
  const dragRef = useRef<NightDrag | null>(null);
  return { dragRef, target, setTarget };
}

export const leavesAfter = (trip: Trip, nights: Night[]) =>
  !!nights.length && nights.at(-1)?.day !== trip.endDate;

function segments(week: Night[]) {
  return week.flatMap<{ column: number; dates: string[]; stay?: Stay }>(({ day, stays }, column) => {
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

export function Departure({
  trip,
  names,
  dated,
  open,
}: {
  trip: Trip;
  names: string[];
  dated?: boolean;
  open: () => void;
}) {
  return (
    <button onClick={open}>
      {dated && (
        <time dateTime={trip.endDate}>
          {formatDate(trip.endDate, { weekday: "short", month: "short", day: "numeric" })}
        </time>
      )}
      <span className="night-copy">
        <CheckOuts names={names} />
        <b>Departure</b>
        <span>
          Itinerary <ChevronRight size={14} />
        </span>
      </span>
    </button>
  );
}

export const checkOutsOn = (trip: Trip, day: string, person?: TravelerId) =>
  staysFor(trip, person)
    .filter((s) => !!s.primaryActivityId && s.checkOut === day)
    .map((s) => stayTitle(trip, s).title ?? "");

/** The nights of one traveler, a week in a row. */
export function NightStrip({ person, onDeparture, ...props }: NightsProps & { person: TravelerId }) {
  const { trip, nights, disabled, selected, onEdit, onDates, onAdd } = props;
  const strip = useRef<HTMLDivElement>(null);
  const columns = useColumns(strip, { narrowest: 104 }, selected);
  const drag = useNightDrag();
  const nightsByDay = new Map(nights.map((n) => [n.day, n]));
  const checkOuts = (day: string) => checkOutsOn(trip, day, person);
  const departure = leavesAfter(trip, nights);
  const length = nights.length + Number(departure);
  const width = Math.min(length, columns);
  return (
    <div ref={strip} className="night-strip" aria-label="Nights" role="group">
      {Array.from({ length: Math.ceil(length / columns) }, (_, i) => {
        const week = nights.slice(i * columns, (i + 1) * columns);
        return (
          <ol key={i} style={{ gridTemplateColumns: "repeat(" + width + ", minmax(0, 1fr))" }}>
            {segments(week).map(({ column, dates, stay }) => {
              const night = sure(week[column]);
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
                        night={sure(nightsByDay.get(day))}
                        stay={stay}
                        checkOuts={stay && stay !== nightsByDay.get(day)?.stays[0] ? [] : checkOuts(day)}
                        trip={trip}
                        disabled={disabled}
                        {...drag}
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
                <Departure trip={trip} names={checkOuts(trip.endDate)} dated open={onDeparture} />
              </li>
            )}
          </ol>
        );
      })}
    </div>
  );
}
