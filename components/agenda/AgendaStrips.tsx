"use client";

import { ChevronDown, Clock3 } from "lucide-react";
import { formatDate, formatTime, type IdeaItem, localEndpoint, zoneBefore } from "@/lib/model";
import { zoneName, zonePlace } from "@/lib/timeZones";
import { CompactItem } from "./CompactItem";
import type { AgendaState } from "./useAgenda";

/** Where transport arrives and the itinerary changes to another time zone. */
export function ClockRow({ agenda }: { agenda: AgendaState }) {
  const { clock, clockChanges, days } = agenda;
  return (
    <div className="ag-row ag-strip ag-clocks" aria-label="Itinerary clock changes">
      <div className="ag-gutter ag-label">
        <Clock3 size={16} />
        <span>Clock</span>
      </div>
      {days.map((day) => {
        const changes = clockChanges.filter((change) => localEndpoint(change).date === day);
        return (
          <div className="ag-strip-cell ag-clock-changes" key={day}>
            {changes.map((change) => {
              const { flight, leg, timed, zone } = change;
              const before = zoneBefore(clock, change);
              return (
                <div key={leg}>
                  <strong>
                    {timed && formatTime(localEndpoint(change).time) + " "}
                    {flight ? (timed ? "landing" : "Landing") : timed ? "arrival" : "Arrival"}
                  </strong>
                  <br />
                  {before === zone ? zoneName(zone) : zonePlace(before) + " → " + zoneName(zone)}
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
  const { allowDrop, days, drop, dropTarget, items, onAnytime, settings } = agenda;
  const ideas = (day: string) =>
    items.filter((item): item is IdeaItem => item.kind === "idea" && item.date === day && !item.blockId);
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
          data-drop={dropTarget?.strip === "idea" && dropTarget.day === day}
          onDragOver={(event) => allowDrop(event, { day, strip: "idea" })}
          onDrop={(event) => drop(event, { day, strip: "idea" })}
        >
          {ideas(day)
            .slice(0, settings.anytime ? undefined : 1)
            .map((idea) => (
              <CompactItem key={idea.id} agenda={agenda} item={idea} />
            ))}
          {!settings.anytime && ideas(day).length > 1 && (
            <button
              type="button"
              className="ag-count"
              aria-label={`Show ${ideas(day).length - 1} more on ${formatDate(day)}`}
              data-hint="Show all"
              onClick={onAnytime}
            >
              +{ideas(day).length - 1}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
