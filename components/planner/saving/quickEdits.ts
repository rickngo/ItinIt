import { agendaItems, type PlacedActivity, type VisitId } from "@/lib/model";
import { applyItem, keepQuickItem } from "@/lib/planning";
import { sure } from "@/lib/sure";
import { quickItem } from "../../visits/quickItems";
import type { EditContext } from "./editContext";

export function quickEdits({
  trip,
  items,
  names: { travelerId },
  agenda,
  saves: { commitEdit, repeated },
  notices: { report, setResult },
  openers: { adjust, show },
  keepChange,
  words: { placement },
}: EditContext) {
  const addQuick = async (day: string, time?: string, name?: string, parentId?: VisitId) => {
    const item = quickItem(day, time, name, parentId);
    if (!name) return show({ kind: "item", initial: item, fresh: true, base: trip });
    try {
      const { next } = repeated({ base: trip, next: applyItem(trip, item, travelerId) });
      const placed = sure(agendaItems(next).find((row) => !items.some((old) => old.id === row.id)));
      const applied = await commitEdit(next, trip, {
        adjust: () => adjust(item),
        background: true,
        afterShown: () => {
          if (!time && !agenda.anytime) agenda.change({ anytime: true });
        },
      });
      if (applied) setResult(placement(placed), true);
    } catch (e) {
      report("add " + name, e, () => addQuick(day, time, name, parentId));
    }
  };
  const keepQuick = async (item: PlacedActivity) => {
    try {
      await keepChange(keepQuickItem(trip, sure(item.activityId)), trip, {
        name: item.title,
        saved: () => setResult(item.title + " · Saved as activity", true),
      });
    } catch (e) {
      report("save " + item.title, e, () => keepQuick(item));
    }
  };
  return { addQuick, keepQuick };
}
