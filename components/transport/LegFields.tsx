import { useState } from "react";
import {
  elapsedTime,
  endpointLabel,
  formatTime,
  localEndpoint,
  type Place,
  type Route,
  type SavedActivity,
  ticketEndpoint,
  type TimeRange,
} from "@/lib/model";
import { zoneName } from "@/lib/timeZones";
import { TicketSummary } from "../visits/TicketTimes";
import { PlaceField } from "../ui/PlaceField";
import { TimeZoneField } from "../ui/TimeZoneField";
import { RequiredLabel } from "../ui/RequiredLabel";
import { airportCode, changeDay, type Clock, type LegDraft } from "./journeyDraft";
import { useAirportZones } from "./useAirportZones";

function Repeated({ value, label, onChange }: { value: Clock; label: string; onChange: (v: Clock) => void }) {
  try {
    if (
      !value.time ||
      ticketEndpoint(value.date, value.time, value.zone).instant ===
        ticketEndpoint(value.date, value.time, value.zone, true).instant
    )
      return null;
  } catch {
    return null;
  }
  return (
    <label>
      {label} · repeated hour
      <select
        value={value.later ? "later" : "earlier"}
        onChange={(e) => onChange({ ...value, later: e.target.value === "later" })}
      >
        <option value="earlier">First occurrence</option>
        <option value="later">Second occurrence</option>
      </select>
    </label>
  );
}

const serviceLabels: Record<string, string> = {
  Train: "Train number",
  Flight: "Flight number",
  Bus: "Bus number",
  Ferry: "Ferry operator",
  Taxi: "Taxi company",
  Car: "Rental company",
  Cycling: "Bike rental",
};

export default function LegFields({
  l,
  index,
  multiple,
  passengers,
  update,
  remove,
  presets,
  custom,
  manage,
  zone,
  time,
  connection,
  ticket,
  reservedRoute,
  home,
}: {
  passengers: React.ReactNode;
  l: LegDraft;
  index: number;
  multiple: boolean;
  update: (v: Partial<LegDraft>) => void;
  remove: () => void;
  presets: SavedActivity[];
  custom: SavedActivity[];
  manage: (mode?: SavedActivity) => void;
  zone: string;
  time?: TimeRange;
  connection: string;
  ticket?: TimeRange;
  reservedRoute?: string;
  /** What a new flight starts with. */
  home?: Route;
}) {
  const [datesOpen, showArrival] = useState(false);
  const type = l.mode.subcategory ?? "";
  const flight = type === "Flight",
    walk = type === "Walking";
  const other = custom.some((m) => m.id === l.mode.id);
  const locations: Record<string, string[]> = {
    Train: ["Departure station", "Arrival station"],
    Bus: ["Boarding stop", "Arrival stop"],
    Ferry: ["Departure port", "Arrival port"],
    Car: ["Pick-up location", "Drop-off location"],
    Taxi: ["Pick-up location", "Drop-off location"],
    Walking: ["Start walking at", "Walk to"],
  };
  const { ready, airportZone } = useAirportZones(() => {
    if (!flight) return;
    // Codes entered before the list arrived left their time zone empty.
    const start = l.start.zone || airportZone(l.from);
    const end = l.end.zone || airportZone(l.to);
    if (start !== l.start.zone || end !== l.end.zone)
      update({ start: { ...l.start, zone: start }, end: { ...l.end, zone: end } });
  });
  const unknown = (location: string) => !ready && airportCode(location);
  const setMode = (id: string) => {
    const mode = [...presets, ...custom].find((m) => m.id === id);
    if (!mode) return manage();
    const air = mode.subcategory === "Flight";
    const zoneAt = (place: string, current: string) => airportZone(place) || (unknown(place) ? "" : current);
    const suggested = !!home && flight && l.from === home.from && l.to === home.to;
    const { from, to } =
      home && air && !l.from && !l.to ? home : suggested && !air ? { from: "", to: "" } : l;
    const startZone = air ? zoneAt(from, l.start.zone) : flight ? zone : l.start.zone;
    const endZone = air ? zoneAt(to, l.end.zone) : flight ? startZone : l.end.zone;
    update({
      mode,
      from,
      to,
      start: { ...l.start, zone: startZone },
      end: { ...l.end, zone: endZone },
      ...(air !== flight ? { startChosen: air, endChosen: air } : {}),
      duration:
        mode.subcategory === "Walking" && time
          ? String((Date.parse(time.end.instant) - Date.parse(time.start.instant)) / 60000)
          : l.duration,
    });
  };
  /** What a place says about the time zones. Without one of its own, the arrival is where it left from. */
  function zoneFrom(field: "from" | "to", { zones }: Place): Partial<LegDraft> {
    if (zones.length !== 1) return {};
    const zone = zones[0]!;
    if (field === "to") return { end: { ...l.end, zone }, endChosen: true };
    return {
      start: { ...l.start, zone },
      startChosen: true,
      ...(l.endChosen ? {} : { end: { ...l.end, zone } }),
    };
  }
  const option = (m: SavedActivity) => (
    <option key={m.id} value={m.id}>
      {m.name}
    </option>
  );
  const differentDay = l.start.date !== l.end.date;
  const showDates =
    datesOpen || flight || differentDay || !!(l.start.time && l.end.time && l.end.time <= l.start.time);
  const zones = [zone, l.start.zone, l.end.zone, airportZone(l.from), airportZone(l.to)];
  const zoneFields = (
    <div className="fields">
      <TimeZoneField
        label="Departure time zone"
        field="zone"
        suggestedZones={zones}
        value={l.start.zone}
        onChange={(z) =>
          update({
            start: { ...l.start, zone: z },
            startChosen: true,
            ...(!flight && l.start.zone === l.end.zone ? { end: { ...l.end, zone: z } } : {}),
          })
        }
      />
      {!walk && (
        <TimeZoneField
          label="Arrival time zone"
          field="arrivalZone"
          suggestedZones={zones}
          value={l.end.zone}
          onChange={(z) => update({ end: { ...l.end, zone: z }, endChosen: true })}
        />
      )}
    </div>
  );
  const arrival = (
    <label>
      Arrival date
      <input
        type="date"
        data-field="arrivalDate"
        value={l.end.date}
        onFocus={() => showArrival(true)}
        onChange={(e) => update({ end: { ...l.end, date: e.target.value } })}
      />
    </label>
  );
  const end = time && localEndpoint(time.end);
  return (
    <fieldset className="journey-leg" aria-label={"Part " + (index + 1)}>
      {multiple && (
        <div className="journey-leg-heading">
          <b>Part {index + 1}</b>
          <button type="button" className="activity-link" onClick={remove}>
            Remove
          </button>
        </div>
      )}
      <div className="fields">
        <label>
          Mode
          <select aria-label="Transport mode" value={l.mode.id} onChange={(e) => setMode(e.target.value)}>
            <optgroup label="Transport presets">{presets.map(option)}</optgroup>
            {!!custom.length && <optgroup label="Custom modes">{custom.map(option)}</optgroup>}
            <option value="new">New custom mode…</option>
          </select>
        </label>
        <label>
          Departure date
          <input
            type="date"
            data-field="date"
            required
            value={l.start.date}
            onChange={(e) => update(changeDay(l, e.target.value))}
          />
        </label>
      </div>
      {other && (
        <div className="journey-line">
          <button type="button" className="activity-link" onClick={() => manage(l.mode)}>
            Edit mode
          </button>
          {l.mode.notes && <small>{l.mode.notes}</small>}
          {l.mode.website && /^https?:\/\//i.test(l.mode.website) && (
            <a href={l.mode.website} target="_blank" rel="noreferrer">
              Website
            </a>
          )}
        </div>
      )}
      <div className="fields">
        {(["from", "to"] as const).map((field, i) => {
          const key = i ? "end" : "start";
          if (!flight)
            return (
              <PlaceField
                key={field}
                label={i ? "To" : "From"}
                field={field}
                value={l[field]}
                placeholder={locations[type]?.[i]}
                onType={(value) => update({ [field]: value })}
                onPick={(place) => update({ [field]: place.name, ...zoneFrom(field, place) })}
                onRecognize={(place) => {
                  if (!l[`${key}Chosen`]) update(zoneFrom(field, place));
                }}
              />
            );
          return (
            <label key={field}>
              <RequiredLabel>{i ? "To airport" : "From airport"}</RequiredLabel>
              <input
                required
                data-field={field}
                value={l[field]}
                placeholder={i ? "HND" : "YEG"}
                onChange={(e) => {
                  const value = e.target.value.toUpperCase();
                  const zone = airportZone(value) || (value.length >= 3 ? "" : l[key].zone);
                  update({ [field]: value, [key]: { ...l[key], zone } });
                }}
              />
            </label>
          );
        })}
      </div>
      <div className="fields">
        <label>
          {!walk && l.end.time ? <RequiredLabel>Depart</RequiredLabel> : "Depart"}
          <input
            aria-label="Departure time"
            data-field="time"
            type="time"
            value={l.start.time}
            onChange={(e) => update({ start: { ...l.start, time: e.target.value } })}
          />
        </label>
        {walk ? (
          <label>
            Duration (min)
            <input
              type="number"
              data-field="duration"
              min={1}
              inputMode="numeric"
              value={l.duration}
              onChange={(e) => update({ duration: e.target.value })}
            />
          </label>
        ) : (
          <label>
            {l.start.time ? <RequiredLabel>Arrive</RequiredLabel> : "Arrive"}
            <input
              aria-label="Arrival time"
              data-field="arrivalTime"
              type="time"
              value={l.end.time}
              onChange={(e) => update({ end: { ...l.end, time: e.target.value } })}
            />
          </label>
        )}
      </div>
      {showDates && !walk && <div className="fields">{arrival}</div>}
      {flight && zoneFields}
      <Repeated value={l.start} label="Departure" onChange={(start) => update({ start })} />
      {!walk && <Repeated value={l.end} label="Arrival" onChange={(end) => update({ end })} />}
      <div className="journey-line">
        <span className="journey-elapsed">
          {time && end
            ? [
                connection,
                elapsedTime(time.start, time.end),
                walk &&
                  "Arrive " + (end.date === l.start.date ? formatTime(end.time) : endpointLabel(time.end)),
              ]
                .filter(Boolean)
                .join(" · ")
            : l.start.time || (!walk && l.end.time)
              ? "Check times"
              : "Anytime"}
        </span>
        {!flight && !walk && !showDates && (
          <button type="button" className="activity-link" onClick={() => showArrival(true)}>
            Arrival date
          </button>
        )}
        {(l.start.time || l.end.time) && (
          <button
            type="button"
            className="activity-link"
            onClick={() =>
              update({
                start: { ...l.start, time: "", later: false },
                end: { ...l.end, time: "", later: false },
              })
            }
          >
            Clear times
          </button>
        )}
      </div>
      {!flight && (
        <details className="leg-zones">
          <summary>
            {zoneName(l.start.zone)}
            {!walk && l.start.zone !== l.end.zone && " → " + zoneName(l.end.zone)}
          </summary>
          {zoneFields}
        </details>
      )}
      {passengers}
      <details className="leg-extras">
        <summary>
          {l.booked ? "Booked" + (l.reference ? " · " + l.reference : "") : "Notes & booking"}
          {l.service && " · " + l.service}
        </summary>
        <div className="extra">
          {!walk && (
            <div className="fields">
              <label>
                {serviceLabels[type] || "Service"}
                <input value={l.service} onChange={(e) => update({ service: e.target.value })} />
              </label>
              {["Train", "Bus", "Flight", "Ferry"].includes(type) && (
                <label>
                  Seat
                  <input value={l.seat} onChange={(e) => update({ seat: e.target.value })} />
                </label>
              )}
            </div>
          )}
          <label className="check">
            <input
              type="checkbox"
              checked={l.booked}
              onChange={(e) => update({ booked: e.target.checked })}
            />
            Booked
          </label>
          {l.booked && (
            <label>
              Reference
              <input
                aria-label="Booking reference"
                value={l.reference}
                onChange={(e) => update({ reference: e.target.value })}
              />
            </label>
          )}
          <label>
            Notes
            <textarea value={l.notes} onChange={(e) => update({ notes: e.target.value })} />
          </label>
        </div>
      </details>
      {reservedRoute && <small>Reserved route · {reservedRoute}</small>}
      {ticket && <TicketSummary ticket={ticket} flight={flight} />}
    </fieldset>
  );
}
