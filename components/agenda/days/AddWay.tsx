import { X } from "lucide-react";
import { TrainPlus } from "../../ui/marks/toolIcons";
import type { AgendaState } from "../useAgenda";

export function AddWay({ agenda, day, top }: { agenda: AgendaState; day: string; top?: number }) {
  const { canAdd, onAddDraft, onCloseWay, showAdd, ways } = agenda;
  const way = ways.get(day);
  if (!way || !showAdd || !onAddDraft || !onCloseWay) return null;
  const label = "Add transport " + way;
  return (
    <div className="ag-way" style={{ top }}>
      <button type="button" disabled={!canAdd} onClick={() => onAddDraft("transport", day, "")}>
        <TrainPlus size={14} aria-hidden="true" /> {label}
      </button>
      <button
        type="button"
        aria-label={"Close " + label}
        data-hint="Close"
        disabled={!canAdd}
        onClick={(event) => {
          const byKeyboard = !event.detail;
          const freeTime = event.currentTarget
            .closest("[data-ag-day]")
            ?.querySelector<HTMLElement>(".ag-add-gap");
          if (byKeyboard) freeTime?.focus({ preventScroll: true });
          onCloseWay(way);
        }}
      >
        <X size={14} />
      </button>
    </div>
  );
}
