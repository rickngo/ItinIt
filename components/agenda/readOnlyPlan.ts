import type { AgendaState } from "./useAgenda";

/** The calendar for somebody else's plan: everything can be read, nothing can be changed. */
export function readOnlyPlan(agenda: AgendaState): AgendaState {
  return {
    ...agenda,
    canAdd: false,
    canEdit: false,
    canMove: false,
    canResize: false,
    showAdd: false,
    dragProps: () => ({ draggable: false, onDragStart: () => {}, onDragEnd: () => {} }),
  };
}
