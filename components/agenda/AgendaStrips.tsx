"use client";

import { Clock3, ClockFading } from "lucide-react";
import { formatDate, formatTime, type IdeaItem, localEndpoint, zoneBefore } from "@/lib/model";
import { zoneName, zonePlace } from "@/lib/timeZones";
import { CompactItem } from "./CompactItem";
import type { AgendaState } from "./useAgenda";

type CellProps = { agenda: AgendaState; day: string };

/** Where transport arrives on a day and the itinerary changes to another time zone. */
export function ClockCell({ agenda, day }: CellProps) {
  const { clock, clockChanges } = agenda;
  const changes = clockChanges.filter((change) => localEndpoint(change).date === day);
  return (
    <div className="ag-strip-cell ag-clock-changes">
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
}

/** Every day's changes to another time zone. */
export function ClockRow({ agenda }: { agenda: AgendaState }) {
  return (
    <div className="ag-row ag-strip ag-clocks" aria-label="Itinerary clock changes">
      <div className="ag-gutter ag-label">
        <Clock3 size={16} role="img" aria-label="Clock" />
      </div>
      {agenda.days.map((day) => (
        <ClockCell key={day} agenda={agenda} day={day} />
      ))}
    </div>
  );
}

/** A day's ideas without a time. */
export const anytimeIdeas = ({ items }: Pick<AgendaState, "items">, day: string) =>
  items.filter((item): item is IdeaItem => item.kind === "idea" && item.date === day && !item.parentId);

/** A day's ideas without a time. Closed, it names the first and counts the rest. */
export function AnytimeCell({ agenda, day, open }: CellProps & { open: boolean }) {
  const { allowDrop, drop, dropTarget, onAnytime } = agenda;
  const ideas = anytimeIdeas(agenda, day);
  return (
    <div
      className="ag-strip-cell"
      data-ag-strip="idea"
      data-ag-strip-day={day}
      data-drop={dropTarget?.strip === "idea" && dropTarget.day === day}
      onDragOver={(event) => allowDrop(event, { day, strip: "idea" })}
      onDrop={(event) => drop(event, { day, strip: "idea" })}
    >
      {ideas.slice(0, open ? undefined : 1).map((idea) => (
        <CompactItem key={idea.id} agenda={agenda} item={idea} />
      ))}
      {!open && ideas.length > 1 && (
        <button
          type="button"
          className="ag-count"
          aria-label={`Show ${ideas.length - 1} more on ${formatDate(day)}`}
          data-hint="Show all"
          onClick={onAnytime}
        >
          +{ideas.length - 1}
        </button>
      )}
    </div>
  );
}

/** Every day's ideas without a time. */
export function AnytimeRow({ agenda }: { agenda: AgendaState }) {
  const { days, onAnytime, settings } = agenda;
  return (
    <div className="ag-row ag-strip ag-anytime">
      <div className="ag-gutter ag-label">
        {onAnytime ? (
          <button type="button" aria-label="Anytime" aria-expanded={settings.anytime} onClick={onAnytime}>
            <ClockFading size={16} aria-hidden="true" />
          </button>
        ) : (
          <ClockFading size={16} role="img" aria-label="Anytime" />
        )}
      </div>
      {days.map((day) => (
        <AnytimeCell key={day} agenda={agenda} day={day} open={settings.anytime} />
      ))}
    </div>
  );
}
