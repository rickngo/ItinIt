import { type ReactNode, useRef } from "react";
import {
  type TravelerId,
  daysBetween,
  formatDate,
  guests,
  type Stay,
  stayStatus,
  type Trip,
} from "@/lib/model";
import { inParts } from "../travelers/PeopleMarks";
import { useColumns } from "../ui/hooks/useColumns";
import { type Night, NightCell } from "./NightCell";
import { checkOutsOn, Departure, leavesAfter, type NightsProps, useNightDrag } from "./NightStrip";
import { firstOf, sure } from "@/lib/sure";

type Block = { id: string; column: number; nights: Night[]; stay?: Stay; people: TravelerId[] };

function blocksOf(trip: Trip, week: Night[]): Block[] {
  const stays = week.flatMap((night, column) =>
    night.stays
      .filter((stay) => !column || stay.checkIn === night.day)
      .map((stay) => ({
        id: stay.id,
        column,
        stay,
        people: guests(trip, stay),
        nights: week.slice(column, column + daysBetween(night.day, stay.checkOut)),
      })),
  );
  const gaps = week.flatMap((night, column) =>
    (night.without ?? []).map(({ ids, ...info }) => ({
      id: night.day + ids.join(),
      column,
      people: ids,
      nights: [{ ...night, ...info, stays: [] }],
    })),
  );
  return [...stays, ...gaps];
}

/** Puts blocks on the first lane that is free, and stretches each down over the lanes that stay empty. */
function inLanes(blocks: Block[]) {
  const lanes: Set<number>[] = [];
  const columnsOf = ({ column, nights }: Block) => nights.map((_, i) => column + i);
  const placed = blocks.map((block) => {
    const taken = columnsOf(block);
    let lane = lanes.findIndex((used) => taken.every((column) => !used.has(column)));
    if (lane < 0) lane = lanes.push(new Set()) - 1;
    for (const column of taken) sure(lanes[lane]).add(column);
    return { ...block, lane };
  });
  return placed.map((block) => {
    let end = block.lane + 1;
    while (end < lanes.length && columnsOf(block).every((column) => !sure(lanes[end]).has(column))) end++;
    return { ...block, height: end - block.lane };
  });
}

/** Every stay of the group, with those of the same night below each other. */
export function EveryonesNights({ onDeparture, ...props }: NightsProps) {
  const { trip, nights, disabled, selected, onEdit, onDates, onAdd } = props;
  const strip = useRef<HTMLDivElement>(null);
  const columns = useColumns(strip, { narrowest: 144 }, selected);
  const drag = useNightDrag();
  const departure = leavesAfter(trip, nights);
  const length = nights.length + Number(departure);
  const width = Math.min(length, columns);
  const date = (day: string, column: number): ReactNode => (
    <li key={day} className="night-date" style={{ gridArea: "1 / " + (column + 1) }}>
      <time dateTime={day}>{formatDate(day, { weekday: "short", month: "short", day: "numeric" })}</time>
    </li>
  );
  return (
    <div ref={strip} className="night-strip night-lanes" aria-label="Nights" role="group">
      {Array.from({ length: Math.ceil(length / columns) }, (_, i) => {
        const week = nights.slice(i * columns, (i + 1) * columns);
        const blocks = inLanes(blocksOf(trip, week));
        const lanes = Math.max(1, ...blocks.map((block) => block.lane + block.height));
        const last = departure && (i + 1) * columns >= length;
        return (
          <ol key={i} style={{ gridTemplateColumns: "repeat(" + width + ", minmax(0, 1fr))" }}>
            {week.map((night, column) => date(night.day, column))}
            {last && date(trip.endDate, week.length)}
            {blocks.map(({ id, column, lane, height, nights, stay, people }) => (
              <li
                key={id}
                className="night-segment"
                data-stay={stay?.id}
                data-status={stay ? stayStatus(stay) : firstOf(nights).status}
                data-selected={!!stay && selected === stay.id}
                style={{
                  gridColumn: column + 1 + " / span " + nights.length,
                  gridRow: lane + 2 + " / span " + height,
                }}
              >
                <div
                  className="night-cells"
                  style={{ gridTemplateColumns: "repeat(" + nights.length + ", minmax(0, 1fr))" }}
                >
                  {nights.map((night) => (
                    <NightCell
                      key={night.day}
                      {...{ trip, night, stay, disabled, onEdit, onDates, ...drag }}
                      day={night.day}
                      dated={false}
                      people={inParts(trip, people) ? people : undefined}
                      checkOuts={[]}
                      onAdd={(day, placeToStay) => onAdd(day, placeToStay, stay ? undefined : people)}
                    />
                  ))}
                </div>
              </li>
            ))}
            {last && (
              <li
                className="night-segment departure"
                style={{ gridColumn: week.length + 1, gridRow: "2 / span " + lanes }}
              >
                <Departure trip={trip} names={checkOutsOn(trip, trip.endDate)} open={onDeparture} />
              </li>
            )}
          </ol>
        );
      })}
    </div>
  );
}
