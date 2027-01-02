"use client";

import { useState } from "react";
import {
  elapsedTime,
  endpointLabel,
  formatTime,
  happensTwice,
  instantAt,
  isCalendarDate,
  localEndpoint,
} from "@/lib/model";
import { isTimeZone } from "@/lib/timeZones";
import { PlaceField } from "../ui/fields/PlaceField";
import { TimeZoneField } from "../ui/fields/TimeZoneField";
import { zoneFrom } from "./changeMode";
import { airportCode, changeDay, type Clock, type LegDraft } from "./transportDraft";
import { airportZone, useAirportZones } from "./useAirportZones";
import type { LegEditing } from "./useLegDraft";
import { DateInput } from "../ui/fields/DateInput";

function Repeated({ value, label, onChange }: { value: Clock; label: string; onChange: (v: Clock) => void }) {
  if (!happensTwice(value)) return null;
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

function ZoneField({ draft, end }: { draft: LegEditing; end: "start" | "end" }) {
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
          const together = now.mode.type !== "Flight" && now.start.zone === now.end.zone;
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

export function ZoneFields({ draft }: { draft: LegEditing }) {
  return (
    <div className="fields">
      <ZoneField draft={draft} end="start" />
      {draft.leg.mode.type !== "Walking" && <ZoneField draft={draft} end="end" />}
    </div>
  );
}

const instantOfClock = ({ date, time, zone }: Clock) =>
  isCalendarDate(date) && time && isTimeZone(zone) ? Date.parse(instantAt(date, time, zone)) : NaN;
const arrivesLater = (l: LegDraft) =>
  l.start.date !== l.end.date || instantOfClock(l.end) <= instantOfClock(l.start);

export const needsArrivalDay = (l: LegDraft) => l.mode.type !== "Walking" && arrivesLater(l);

const updating =
  ({ change }: LegEditing) =>
  (patch: Partial<LegDraft>) =>
    change((now) => ({ ...now, ...patch }));

export function DepartureDay({ draft: { leg, change } }: { draft: LegEditing }) {
  return (
    <label>
      Day
      <DateInput
        data-field="date"
        required
        value={leg.start.date}
        onChange={(day) => change((now) => ({ ...now, ...changeDay(now, day) }))}
      />
    </label>
  );
}

export function LegClocks({ draft }: { draft: LegEditing }) {
  const { leg: l } = draft;
  const update = updating(draft);
  return (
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
      {l.mode.type === "Walking" ? (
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
  );
}

export function ArrivalDay({ draft }: { draft: LegEditing }) {
  const { end } = draft.leg;
  return (
    <label>
      Arrival day
      <DateInput
        data-field="arrivalDate"
        value={end.date}
        onChange={(day) => updating(draft)({ end: { ...end, date: day } })}
      />
    </label>
  );
}

export function TimeFields({ draft }: { draft: LegEditing }) {
  const { leg: l } = draft;
  const { time, connection } = draft.check;
  const walk = l.mode.type === "Walking";
  const [open, setOpen] = useState(l.start.date !== l.end.date);
  const another = !walk && (open || arrivesLater(l));
  const update = updating(draft);
  const end = time && localEndpoint(time.end);
  return (
    <>
      <DepartureDay draft={draft} />
      <LegClocks draft={draft} />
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
      {another && <ArrivalDay draft={draft} />}
      <Repeated value={l.start} label="Departure" onChange={(start) => update({ start })} />
      {!walk && <Repeated value={l.end} label="Arrival" onChange={(end) => update({ end })} />}
      <ZoneFields draft={draft} />
      <small className="leg-elapsed" role="status">
        {time &&
          end &&
          [
            elapsedTime(time.start, time.end),
            walk && "Arrive " + (end.date === l.start.date ? formatTime(end.time) : endpointLabel(time.end)),
            connection && connection + " after the previous leg",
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

type RouteEnd = { draft: LegEditing; field: "from" | "to"; label: string };
const clockOf = { from: "start", to: "end" } as const;

function StopField({ draft: { leg, change, recognize }, field, label }: RouteEnd) {
  return (
    <PlaceField
      label={label}
      field={field}
      kind="stop"
      value={leg[field]}
      placeholder={locations[leg.mode.type ?? ""]?.[field === "to" ? 1 : 0]}
      onType={(value) => change((now) => ({ ...now, [field]: value }))}
      onPick={(place) => change((now) => zoneFrom({ ...now, [field]: place.name }, field, place))}
      onRecognize={(place) =>
        recognize((now) => (now[`${clockOf[field]}Chosen`] ? now : zoneFrom(now, field, place)))
      }
    />
  );
}

function AirportField({ draft, field, label, ready }: RouteEnd & { ready: boolean }) {
  const { leg, change } = draft;
  const value = leg[field];
  const end = clockOf[field];
  const [entered, setEntered] = useState(value);
  const enter = (text: string) => {
    const place = text.toUpperCase();
    const zone = airportZone(place) || (place.length >= 3 ? "" : leg[end].zone);
    change((now) => ({ ...now, [field]: place, [end]: { ...now[end], zone } }));
  };
  const unknown = ready && entered === value && airportCode(value);
  return (
    <div className="leg-airport">
      <PlaceField
        label={label + " airport"}
        field={field}
        kind="airport"
        value={value}
        done={airportCode(value)}
        placeholder="City or code"
        onType={enter}
        onPick={(place) => enter(place.name)}
        onDone={() => setEntered(value)}
      />
      {unknown && !(airportZone(value) && isTimeZone(leg[end].zone)) && <ZoneField draft={draft} end={end} />}
    </div>
  );
}

export function RouteFields({ draft }: { draft: LegEditing }) {
  const ready = useAirportZones(draft.leg, (known) => draft.recognize(() => known));
  const flight = draft.leg.mode.type === "Flight";
  return (["from", "to"] as const).map((field) => {
    const end = { draft, field, label: field === "from" ? "From" : "To" };
    return flight ? <AirportField key={field} {...end} ready={ready} /> : <StopField key={field} {...end} />;
  });
}
