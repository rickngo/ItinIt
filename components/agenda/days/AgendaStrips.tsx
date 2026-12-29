"use client";

import { memo } from "react";
import { ClockFading } from "lucide-react";
import { formatDate, type IdeaItem } from "@/lib/model";
import { CompactItem } from "../cards/CompactItem";
import type { AgendaState, CalendarState } from "../useAgenda";

type CellProps = { agenda: AgendaState; day: string };

export const anytimeIdeas = ({ items }: Pick<AgendaState, "items">, day: string) =>
  items.filter((item): item is IdeaItem => item.kind === "idea" && item.date === day && !item.parentId);

export const AnytimeCell = memo(function AnytimeCell({ agenda, day, open }: CellProps & { open: boolean }) {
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
});

export function AnytimeRow({ agenda }: { agenda: CalendarState }) {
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
        <AnytimeCell key={day} agenda={agenda.onDay(day)} day={day} open={settings.anytime} />
      ))}
    </div>
  );
}
