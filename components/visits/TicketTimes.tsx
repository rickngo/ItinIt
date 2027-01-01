import { endpointLabel, happensTwice, type TimeRange } from "@/lib/model";
import { RequiredLabel } from "../ui/fields/RequiredLabel";
import { TimeZoneField } from "../ui/fields/TimeZoneField";
import type { LocalTime } from "./ticket";
import { DateInput } from "../ui/fields/DateInput";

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
  return (
    <fieldset className="ticket-fields">
      <legend>{label}</legend>
      <div className="fields">
        <label>
          <RequiredLabel>{label} date</RequiredLabel>
          <DateInput
            data-field={field + "Date"}
            required
            value={value.date}
            onChange={(day) => onChange({ ...value, date: day })}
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
      {happensTwice(value) && (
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
