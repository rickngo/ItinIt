"use client";

import { Plus, X } from "lucide-react";
import type { IdeaItem, OutingItem } from "@/lib/model";
import { CompactItem } from "./CompactItem";
import type { AgendaState } from "./useAgenda";

/** The stops an outing could include, and a place to drop more. */
export function PossibleStops({
  agenda,
  item,
  id,
  suggestions,
}: {
  agenda: AgendaState;
  item: OutingItem;
  id: string;
  suggestions: IdeaItem[];
}) {
  const { allowDrop, canAdd, closeStops, drop, onAdd, panel, showAdd } = agenda;
  return (
    <div
      className="ag-suggestions"
      id={id}
      ref={panel}
      onDragOver={(event) => allowDrop(event, { day: item.date, blockId: item.id })}
      onDrop={(event) => drop(event, { day: item.date, blockId: item.id })}
    >
      <div className="ag-stops-heading">
        <strong>Possible stops</strong>
        <button type="button" aria-label="Close possible stops" data-hint="Close" onClick={closeStops}>
          <X size={16} />
        </button>
      </div>
      {suggestions.map((suggestion) => (
        <CompactItem key={suggestion.id} agenda={agenda} item={suggestion} />
      ))}
      {showAdd && (
        <button
          type="button"
          className="ag-empty"
          disabled={!canAdd}
          onClick={() => {
            closeStops();
            onAdd?.(item.date, undefined, undefined, item.id);
          }}
        >
          <Plus size={14} aria-hidden="true" /> Add suggestion
        </button>
      )}
    </div>
  );
}
