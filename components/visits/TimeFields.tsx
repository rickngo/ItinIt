"use client";

import { Clock3, ClockFading } from "lucide-react";
import { zoneName } from "@/lib/timeZones";
import type { VisitFormState } from "./useVisitForm";
import { DateInput } from "../ui/fields/DateInput";

const placements = [
  { value: "anytime", label: "Anytime", Icon: ClockFading },
  { value: "timed", label: "Timed", Icon: Clock3 },
] as const;

export function TimeFields({ form }: { form: VisitFormState }) {
  const { booked, choice, dispatch, holds, initial, item, timed } = form;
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
            onClick={() => dispatch({ type: "placement", placement: value })}
          >
            <Icon size={16} aria-hidden="true" />
            {value === "anytime" && item.parentId ? "Possible stop" : label}
          </button>
        ))}
      </div>
      <DayField form={form} />
      <ClockTimes form={form} />
    </>
  );
}

export function DayField({ form }: { form: VisitFormState }) {
  const { date, dispatch, trip } = form;
  return (
    <>
      <label>
        Day
        <DateInput
          data-field="date"
          data-autofocus
          min={trip.startDate}
          max={trip.endDate}
          value={date}
          onChange={(day) => dispatch({ type: "day", day })}
        />
      </label>
      <WhichDay form={form} />
    </>
  );
}

function WhichDay({ form: { dispatch, twoDays } }: { form: VisitFormState }) {
  if (!twoDays) return null;
  return (
    <div className="toggle" role="group" aria-label="Time zone">
      {twoDays.zones.map((zone) => (
        <button
          key={zone}
          type="button"
          aria-pressed={zone === twoDays.chosen}
          onClick={() => dispatch({ type: "item", values: { agendaZone: zone } })}
        >
          {zoneName(zone)}
        </button>
      ))}
    </div>
  );
}

export function ClockTimes({ form }: { form: VisitFormState }) {
  const { agendaZone, dispatch, end, item, late, severalZones, start, timed, twoDays } = form;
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
            onChange={(event) => dispatch({ type: "start", start: event.target.value })}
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
            onChange={(event) => dispatch({ type: "end", end: event.target.value })}
          />
        </label>
      </div>
      {timed && !twoDays && (item.ticketTime || severalZones) && <small>{zoneName(agendaZone)}</small>}
      {timed && (late || (start && start < "06:00")) && (
        <label className="check">
          <input
            type="checkbox"
            checked={late}
            onChange={(event) => dispatch({ type: "late", late: event.target.checked })}
          />
          Starts after midnight
        </label>
      )}
    </>
  );
}
