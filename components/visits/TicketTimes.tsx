import { endpointLabel, ticketEndpoint, type TimeRange } from "@/lib/model";
import { RequiredLabel } from "../ui/fields/RequiredLabel";
import { TimeZoneField } from "../ui/fields/TimeZoneField";
import type { LocalTime } from "./ticket";

export function TicketFields({
  label,
  field,
  value,
  onChange,
  showZone,
  suggestedZones,
}: {
  label: string;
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
