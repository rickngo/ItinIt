"use client";

import { AddWindow } from "../../adding/AddWindow";
import { useAnchoredWindow } from "../../ui/hooks/useAnchoredWindow";
import { Plus, X } from "lucide-react";
import { dayOf, type IdeaItem, type VisitItem } from "@/lib/model";
import { CompactItem } from "../cards/CompactItem";
import type { AgendaState } from "../useAgenda";

export function PossibleStops({
  agenda,
  item,
  id,
  suggestions,
}: {
  agenda: AgendaState;
  item: VisitItem;
  id: string;
  suggestions: IdeaItem[];
}) {
  const { allowDrop, canAdd, closeStops, drop, panel, showAdd } = agenda;
  const { anchor, button, close, open, style } = useAnchoredWindow("--stop");
  return (
    <div
      className="ag-suggestions"
      id={id}
      ref={panel}
      onDragOver={(event) => allowDrop(event, { day: dayOf(item), parentId: item.id })}
      onDrop={(event) => drop(event, { day: dayOf(item), parentId: item.id })}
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
        <button type="button" className="ag-empty" style={style} disabled={!canAdd} {...button}>
          <Plus size={14} aria-hidden="true" /> Add suggestion
        </button>
      )}
      {open && <AddWindow day={dayOf(item)} parentId={item.id} anchor={anchor} onClose={close} />}
    </div>
  );
}
