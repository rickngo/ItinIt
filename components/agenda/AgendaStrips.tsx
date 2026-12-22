"use client";

import { ChevronDown, Clock3 } from "lucide-react";
import { formatTime, localEndpoint, zoneAtInstant } from "@/lib/model";
import { zoneName, zonePlace } from "@/lib/timeZones";
import { CompactItem } from "./CompactItem";
import type { AgendaState } from "./useAgenda";

/** Where a flight lands and the itinerary changes to another time zone. */
export function ClockRow({ agenda }: { agenda: AgendaState }) {
  const { days, landings, trip } = agenda;
  return (
    <div className="ag-row ag-strip ag-clocks" aria-label="Itinerary clock changes">
      <div className="ag-gutter ag-label">
        <Clock3 size={16} />
        <span>Clock</span>
      </div>
      {days.map((day) => {
        const changes = landings.filter((end) => localEndpoint(end).date === day);
        return (
          <div className="ag-strip-cell ag-clock-changes" key={day}>
            {changes.map((end, index) => {
              const local = localEndpoint(end);
              const before = zoneAtInstant(
                trip.timeZone,
                landings,
                new Date(Date.parse(end.instant) - 1).toISOString(),
              );
              return (
                <div key={index}>
                  <strong>{formatTime(local.time)} landing</strong>
                  <br />
                  {before === end.zone ? zoneName(end.zone) : zonePlace(before) + " → " + zoneName(end.zone)}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

/** Ideas that have a day but no time. */
export function AnytimeRow({ agenda }: { agenda: AgendaState }) {
  const { allowDrop, days, drop, items, onAnytime, settings } = agenda;
  return (
    <div className="ag-row ag-strip ag-anytime">
      <div className="ag-gutter ag-label">
        {onAnytime ? (
          <button type="button" aria-expanded={settings.anytime} onClick={onAnytime}>
            <ChevronDown size={14} /> Anytime
          </button>
        ) : (
          "Anytime"
        )}
      </div>
      {days.map((day) => (
        <div
          key={day}
          className="ag-strip-cell"
          onDragOver={(event) => allowDrop(event, { day, strip: "idea" })}
          onDrop={(event) => drop(event, { day, strip: "idea" })}
        >
          {settings.anytime ? (
            items
              .filter((item) => item.date === day && !item.blockId && item.kind === "idea")
              .map((idea) => <CompactItem key={idea.id} agenda={agenda} item={idea} />)
          ) : (
            <span className="ag-count">
              {items.filter((item) => item.date === day && !item.blockId && item.kind === "idea").length ||
                ""}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
