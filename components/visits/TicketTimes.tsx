import { endpointLabel, isCalendarDate, localEndpoint, ticketEndpoint, type TimeRange } from "@/lib/model";
import { isTimeZone } from "@/lib/timeZones";
import { RequiredLabel } from "../ui/RequiredLabel";
import { TimeZoneField } from "../ui/TimeZoneField";

type LocalTime = ReturnType<typeof localEndpoint> & { later?: boolean };

export function ticketInput(endpoint: TimeRange["start"]): LocalTime {
  const local = localEndpoint(endpoint);
  return {
    ...local,
    later:
      Date.parse(ticketEndpoint(local.date, local.time, local.zone).instant) !== Date.parse(endpoint.instant),
  };
}

export function readTicket(start: LocalTime, end: LocalTime): TimeRange {
  function read(local: LocalTime) {
    if (!isTimeZone(local.zone)) throw Error("Choose a valid time zone for each local time.");
    return ticketEndpoint(local.date, local.time, local.zone, local.later);
  }
  const ticket = { start: read(start), end: read(end) };
  if (Date.parse(ticket.end.instant) <= Date.parse(ticket.start.instant))
    throw Error("The arrival or end must follow the start after converting both time zones.");
  return ticket;
}

/** The field that keeps these times from being read. */
export function ticketProblem(start: LocalTime, end: LocalTime): string {
  if (!isTimeZone(start.zone)) return "ticketStartZone";
  for (const [name, local] of [
    ["ticketStart", start],
    ["ticketEnd", end],
  ] as const) {
    if (!isCalendarDate(local.date)) return name + "Date";
    try {
      ticketEndpoint(local.date, local.time, local.zone, local.later);
    } catch {
      return name + "Time";
    }
  }
  return "ticketEndTime";
}

export function TicketFields({
  label,
  field,
  value,
  onChange,
  showZone,
  suggestedZones,
}: {
  label: string;
  /** Lets the form find these inputs to report a problem with them. */
  field: string;
  value: LocalTime;
  onChange: (value: LocalTime) => void;
  showZone: boolean;
  suggestedZones?: string[];
}) {
  let repeated = false;
  try {
    repeated =
      ticketEndpoint(value.date, value.time, value.zone).instant !==
      ticketEndpoint(value.date, value.time, value.zone, true).instant;
  } catch {
    /* Incomplete inputs are validated on save. */
  }
  return (
    <fieldset className="ticket-fields">
      <legend>{label}</legend>
      <div className="fields">
        <label>
          <RequiredLabel>{label} date</RequiredLabel>
          <input
            type="date"
            data-field={field + "Date"}
            required
            value={value.date}
            onChange={(e) => onChange({ ...value, date: e.target.value })}
          />
        </label>
        <label>
          <RequiredLabel>{label} time</RequiredLabel>
          <input
            type="time"
            data-field={field + "Time"}
            required
            value={value.time}
            onChange={(e) => onChange({ ...value, time: e.target.value })}
          />
        </label>
      </div>
      {showZone && (
        <TimeZoneField
          label={label + " time zone"}
          field={field + "Zone"}
          value={value.zone}
          suggestedZones={suggestedZones}
          onChange={(zone) => onChange({ ...value, zone })}
        />
      )}
      {repeated && (
        <label>
          Repeated hour
          <select
            value={value.later ? "later" : "earlier"}
            onChange={(e) => onChange({ ...value, later: e.target.value === "later" })}
          >
            <option value="earlier">First occurrence</option>
            <option value="later">Second occurrence</option>
          </select>
        </label>
      )}
    </fieldset>
  );
}

export function TicketSummary({ ticket, flight }: { ticket: TimeRange; flight: boolean }) {
  return (
    <div className="ticket-summary">
      <strong>{flight ? "Flight confirmation" : "Original booking"}</strong>
      <div>
        {flight ? "Departs" : "Starts"} · {endpointLabel(ticket.start)}
      </div>
      <div>
        {flight ? "Arrives" : "Ends"} · {endpointLabel(ticket.end)}
      </div>
    </div>
  );
}
