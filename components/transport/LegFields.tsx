"use client";

import { useState } from "react";
import { elapsedTime, endpointLabel, formatTime, localEndpoint, ticketEndpoint } from "@/lib/model";
import { isTimeZone } from "@/lib/timeZones";
import { PlaceField } from "../ui/PlaceField";
import { RequiredLabel } from "../ui/RequiredLabel";
import { TimeZoneField } from "../ui/TimeZoneField";
import { zoneFrom } from "./changeMode";
import { airportCode, changeDay, type Clock, type LegDraft } from "./journeyDraft";
import { airportZone, useAirportZones } from "./useAirportZones";
import type { LegDraftState } from "./useLegDraft";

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

function ZoneField({ draft, end }: { draft: LegDraftState; end: "start" | "end" }) {
  const { leg: l, trip, change } = draft;
  return (
    <TimeZoneField
      label={end === "start" ? "Departure time zone" : "Arrival time zone"}
      field={end === "start" ? "zone" : "arrivalZone"}
      suggestedZones={[trip.timeZone, l.start.zone, l.end.zone, airportZone(l.from), airportZone(l.to)]}
      value={l[end].zone}
      onChange={(zone) =>
        change((now) => {
          if (end === "end") return { ...now, end: { ...now.end, zone }, endChosen: true };
          const together = now.mode.subcategory !== "Flight" && now.start.zone === now.end.zone;
          return {
            ...now,
            start: { ...now.start, zone },
            startChosen: true,
            ...(together ? { end: { ...now.end, zone } } : {}),
          };
        })
      }
    />
  );
}

/** When a part leaves and arrives, or how long a walk takes. */
export function TimeFields({ draft }: { draft: LegDraftState }) {
  const { leg: l, change } = draft;
  const { time, connection } = draft.check;
  const walk = l.mode.subcategory === "Walking";
  const overnight = !!(
    l.start.time &&
    l.end.time &&
    l.end.time <= l.start.time &&
    l.start.zone === l.end.zone
  );
  const [open, setOpen] = useState(l.start.date !== l.end.date);
  const another = !walk && (open || overnight || l.start.date !== l.end.date);
  const update = (patch: Partial<LegDraft>) => change((now) => ({ ...now, ...patch }));
  const end = time && localEndpoint(time.end);
  return (
    <>
      <label>
        Day
        <input
          type="date"
          data-field="date"
          required
          value={l.start.date}
          onChange={(e) => {
            const day = e.target.value;
            change((now) => ({ ...now, ...changeDay(now, day) }));
          }}
        />
      </label>
      <div className="fields">
        <label>
          Depart
          <input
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
            Arrive
            <input
              data-field="arrivalTime"
              type="time"
              value={l.end.time}
              onChange={(e) => update({ end: { ...l.end, time: e.target.value } })}
            />
          </label>
        )}
      </div>
      {!walk && (
        <label className="check">
          <input
            type="checkbox"
            checked={another}
            onChange={(e) => {
              setOpen(e.target.checked);
              if (!e.target.checked) update({ end: { ...l.end, date: l.start.date } });
            }}
          />
          Arrives on another day
        </label>
      )}
      {another && (
        <label>
          Arrival day
          <input
            type="date"
            data-field="arrivalDate"
            value={l.end.date}
            onChange={(e) => update({ end: { ...l.end, date: e.target.value } })}
          />
        </label>
      )}
      <Repeated value={l.start} label="Departure" onChange={(start) => update({ start })} />
      {!walk && <Repeated value={l.end} label="Arrival" onChange={(end) => update({ end })} />}
      <div className="fields">
        <ZoneField draft={draft} end="start" />
        {!walk && <ZoneField draft={draft} end="end" />}
      </div>
      <small className="leg-elapsed" role="status">
        {time &&
          end &&
          [
            elapsedTime(time.start, time.end),
            walk && "Arrive " + (end.date === l.start.date ? formatTime(end.time) : endpointLabel(time.end)),
            connection && connection + " after the previous part",
          ]
            .filter(Boolean)
            .join(" · ")}
      </small>
      {(l.start.time || l.end.time) && (
        <button
          type="button"
          className="activity-link leg-clear"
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
    </>
  );
}

const locations: Record<string, [string, string]> = {
  Train: ["Departure station", "Arrival station"],
  Bus: ["Boarding stop", "Arrival stop"],
  Ferry: ["Departure port", "Arrival port"],
  Car: ["Pick-up location", "Drop-off location"],
  Taxi: ["Pick-up location", "Drop-off location"],
  Walking: ["Start walking at", "Walk to"],
};

/** Where a part starts and ends. An airport says its time zone, unless it isn't known here. */
export function RouteFields({ draft }: { draft: LegDraftState }) {
  const { leg: l, change } = draft;
  const type = l.mode.subcategory ?? "";
  const ready = useAirportZones(l, (known) => change(() => known));
  return (["from", "to"] as const).map((field, i) => {
    const key = i ? "end" : "start";
    const words = i ? "To" : "From";
    if (type !== "Flight")
      return (
        <PlaceField
          key={field}
          label={words}
          field={field}
          value={l[field]}
          placeholder={locations[type]?.[i]}
          onType={(value) => change((now) => ({ ...now, [field]: value }))}
          onPick={(place) => change((now) => zoneFrom({ ...now, [field]: place.name }, field, place))}
          onRecognize={(place) => change((now) => (now[`${key}Chosen`] ? now : zoneFrom(now, field, place)))}
        />
      );
    return (
      <div key={field} className="leg-airport">
        <label>
          <RequiredLabel>{words + " airport"}</RequiredLabel>
          <input
            required
            data-field={field}
            value={l[field]}
            placeholder={i ? "HND" : "YEG"}
            onChange={(e) => {
              const value = e.target.value.toUpperCase();
              const zone = airportZone(value) || (value.length >= 3 ? "" : l[key].zone);
              change((now) => ({ ...now, [field]: value, [key]: { ...now[key], zone } }));
            }}
          />
        </label>
        {ready && airportCode(l[field]) && !(airportZone(l[field]) && isTimeZone(l[key].zone)) && (
          <ZoneField draft={draft} end={key} />
        )}
      </div>
    );
  });
}
