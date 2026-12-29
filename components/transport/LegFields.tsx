"use client";

import { useState } from "react";
import { elapsedTime, endpointLabel, formatTime, localEndpoint, ticketEndpoint } from "@/lib/model";
import { isTimeZone } from "@/lib/timeZones";
import { PlaceField } from "../ui/fields/PlaceField";
import { RequiredLabel } from "../ui/fields/RequiredLabel";
import { TimeZoneField } from "../ui/fields/TimeZoneField";
import { zoneFrom } from "./changeMode";
import { airportCode, changeDay, type Clock, type LegDraft } from "./transportDraft";
import { airportZone, useAirportZones } from "./useAirportZones";
import type { LegEditing } from "./useLegDraft";

function happensTwice({ date, time, zone }: Clock) {
  try {
    return (
      !!time && ticketEndpoint(date, time, zone).instant !== ticketEndpoint(date, time, zone, true).instant
    );
  } catch {
    return false;
  }
}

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

const arrivesLater = ({ start, end }: LegDraft) =>
  start.date !== end.date || !!(start.time && end.time && end.time <= start.time && start.zone === end.zone);

export const needsArrivalDay = (l: LegDraft) => l.mode.type !== "Walking" && arrivesLater(l);

const updating =
  ({ change }: LegEditing) =>
  (patch: Partial<LegDraft>) =>
    change((now) => ({ ...now, ...patch }));

export function DepartureDay({ draft: { leg, change } }: { draft: LegEditing }) {
  return (
    <label>
      Day
      <input
        type="date"
        data-field="date"
        required
        value={leg.start.date}
        onChange={(e) => {
          const day = e.target.value;
          change((now) => ({ ...now, ...changeDay(now, day) }));
        }}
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
      <input
        type="date"
        data-field="arrivalDate"
        value={end.date}
        onChange={(e) => updating(draft)({ end: { ...end, date: e.target.value } })}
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

export function RouteFields({ draft }: { draft: LegEditing }) {
  const { leg: l, change, recognize } = draft;
  const type = l.mode.type ?? "";
  const ready = useAirportZones(l, (known) => recognize(() => known));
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
          onRecognize={(place) =>
            recognize((now) => (now[`${key}Chosen`] ? now : zoneFrom(now, field, place)))
          }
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
