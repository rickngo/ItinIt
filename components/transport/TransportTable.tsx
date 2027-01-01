import { formatDate, formatTime, localEndpoint, type Transport, type Trip } from "@/lib/model";
import { DayTable } from "../ui/lists/DayTable";
import { TransportPeople, TransportStatus } from "./TransportDeparture";
import type { TransportRow } from "./transportRows";
import { lastOf } from "@/lib/sure";

function clockOf({ first, legs }: TransportRow) {
  const start = first.departure && localEndpoint(first.departure);
  const arrival = lastOf(legs).arrival;
  const end = arrival && localEndpoint(arrival);
  if (!start && !end) return "Time pending";
  const later = end && end.date !== first.date ? " " + formatDate(end.date) : "";
  return [start ? formatTime(start.time) : "Pending", end ? formatTime(end.time) + later : "Pending"].join(
    " → ",
  );
}

/** A row for each transport, with who is on it on the day it leaves. */
export function TransportTable({
  trip,
  rows,
  selected,
  disabled,
  onOpen,
}: {
  trip: Trip;
  rows: TransportRow[];
  selected?: string;
  disabled: boolean;
  onOpen: (transport: Transport) => void;
}) {
  if (!rows.length) return null;
  return (
    <DayTable
      label="Transport"
      heading="Route"
      days={[...new Set(rows.map((row) => row.first.date))].sort()}
      rows={rows.map((row) => ({
        id: row.transport.id,
        selected: selected === row.transport.id,
        heading: (
          <button
            type="button"
            disabled={disabled}
            data-transport={row.transport.id}
            aria-pressed={selected === row.transport.id}
            aria-description={row.schedule}
            onClick={() => onOpen(row.transport)}
          >
            <b>{row.title}</b>
            <span>{row.modes}</span>
            <TransportStatus row={row} />
            {row.warning && <strong className="booking-warning">{row.warning}</strong>}
          </button>
        ),
        cell: (day) =>
          day === row.first.date && (
            <>
              <span className="day-table-time">{clockOf(row)}</span>
              <TransportPeople trip={trip} row={row} />
            </>
          ),
      }))}
    />
  );
}
