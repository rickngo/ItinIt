import type { AgendaState } from "./useAgenda";

export function readOnlyPlan(agenda: AgendaState): AgendaState {
  return {
    ...agenda,
    canAdd: false,
    canEdit: false,
    canMove: false,
    canResize: false,
    showAdd: false,
    onMenu: () => {},
    dragProps: () => ({ draggable: false, onDragStart: () => {}, onDragEnd: () => {} }),
  };
}
