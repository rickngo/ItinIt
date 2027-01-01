import { asId, type AnyId, type TransportId, minuteTime } from "@/lib/model";
import { type DraftKind, type DraggedId, QUICK_ITEM } from "../agendaDrag";
import type { AgendaPlan } from "../useAgendaPlan";
import { type Dragged, type DropTarget, isSeparatePlans, landingRules } from "./landing";

export function useLanding({
  canMove,
  dates,
  items,
  onAddDraft,
  onMove,
  onMoveSeparatePlans,
  onQuick,
  readOnly,
  selecting,
  trip,
}: AgendaPlan) {
  "use memo";

  const rules = landingRules({ canMove, dates, items, readOnly, selecting, trip });
  const canLand = (target: DropTarget, source?: Dragged, placeToStay?: boolean) =>
    (!source || !isSeparatePlans(source) || !!onMoveSeparatePlans) &&
    rules.canLand(target, source, placeToStay);
  const canStart = (target: DropTarget) => !!onAddDraft && rules.canStart(target);

  function start(draft: DraftKind, target: DropTarget, transportId?: TransportId) {
    if (target.minute === undefined || !onAddDraft) return false;
    onAddDraft(draft, target.day, minuteTime(target.minute), transportId);
    return true;
  }

  function place(id: AnyId | DraggedId, target: DropTarget, night?: string) {
    const separatePlans = trip.separatePlans.find((row) => row.id === id);
    if (separatePlans) {
      if (target.minute === undefined) return false;
      onMoveSeparatePlans?.(separatePlans.id, target.day, minuteTime(target.minute));
      return true;
    }
    const at = rules.placeOf(id, target, night);
    if (!at) return false;
    if (id === QUICK_ITEM) onQuick?.(at.day, at.time, undefined, target.parentId);
    else onMove?.(asId(id), at.day, at.time, target.parentId, "drag");
    return true;
  }

  return {
    canLand,
    canStart,
    firstMinute: rules.firstMinute,
    isPlaceToStay: rules.isPlaceToStay,
    place,
    start,
  };
}
