"use client";
import { dayMemo } from "./dayMemo";

import { ClockFading } from "lucide-react";
import { dayOf, type IdeaItem } from "@/lib/model";
import { CompactItem } from "../cards/CompactItem";
import type { AgendaState, CalendarState } from "../useAgenda";
import { ShowMore, RowLabel } from "./FoldingRow";

type CellProps = { agenda: AgendaState; day: string };

export const anytimeIdeas = ({ items }: Pick<AgendaState, "items">, day: string) =>
  items.filter((item): item is IdeaItem => item.kind === "idea" && dayOf(item) === day && !item.parentId);

export const AnytimeCell = dayMemo(function AnytimeCell({
  agenda,
  day,
  open,
}: CellProps & { open: boolean }) {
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
      {!open && <ShowMore count={ideas.length - 1} day={day} onFold={onAnytime} />}
    </div>
  );
});

export function AnytimeRow({ agenda }: { agenda: CalendarState }) {
  const { days, onAnytime, settings } = agenda;
  return (
    <div className="ag-row ag-strip ag-anytime">
      <RowLabel icon={ClockFading} name="Anytime" open={settings.anytime} onFold={onAnytime} />
      {days.map((day) => (
        <AnytimeCell key={day} agenda={agenda.onDay(day)} day={day} open={settings.anytime} />
      ))}
    </div>
  );
}
