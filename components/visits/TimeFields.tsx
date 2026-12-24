"use client";

import { Clock3, ClockFading } from "lucide-react";
import { zoneName } from "@/lib/timeZones";
import type { VisitFormState } from "./useVisitForm";

const placements = [
  { value: "anytime", label: "Anytime", Icon: ClockFading },
  { value: "timed", label: "Timed", Icon: Clock3 },
] as const;

/** A day, and a start and end unless it can happen at any time. */
export function TimeFields({ form }: { form: VisitFormState }) {
  const { booked, changeDay, changePlacement, choice, date, holds, initial, item, timed, trip } = form;
  const needsTime = holds || choice || booked || initial.booked;
  return (
    <>
      <div className="toggle" role="group" aria-label="Placement">
        {placements.map(({ value, label, Icon }) => (
          <button
            key={value}
            type="button"
            disabled={value === "anytime" && needsTime}
            aria-pressed={(value === "timed") === timed}
            onClick={() => changePlacement(value)}
          >
            <Icon size={16} aria-hidden="true" />
            {value === "anytime" && item.parentId ? "Possible stop" : label}
          </button>
        ))}
      </div>
      <label>
        Day
        <input
          type="date"
          data-field="date"
          data-autofocus
          min={trip.startDate}
          max={trip.endDate}
          value={date}
          onChange={(event) => changeDay(event.target.value)}
        />
      </label>
      <ClockTimes form={form} />
    </>
  );
}

/** The start and end. Without a start, it is for any time that day. */
export function ClockTimes({ form }: { form: VisitFormState }) {
  const { agendaZone, changeEnd, changeStart, end, item, late, setLate, severalZones, start, timed } = form;
  return (
    <>
      <div className="fields">
        <label>
          Start
          <input
            type="time"
            aria-label="Start time"
            data-field="time"
            value={start}
            onChange={(event) => changeStart(event.target.value)}
          />
        </label>
        <label>
          End
          <input
            type="time"
            aria-label="End time"
            data-field="endTime"
            disabled={!timed}
            value={timed ? end : ""}
            onChange={(event) => changeEnd(event.target.value)}
          />
        </label>
      </div>
      {timed && (item.ticketTime || severalZones) && <small>{zoneName(agendaZone)}</small>}
      {timed && (late || (start && start < "06:00")) && (
        <label className="check">
          <input type="checkbox" checked={late} onChange={(event) => setLate(event.target.checked)} />
          Starts after midnight
        </label>
      )}
    </>
  );
}
