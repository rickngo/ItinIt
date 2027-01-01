import { type ActivityId, agendaItems, type ItemDraft } from "@/lib/model";
import { applyItem } from "@/lib/planning";
import { lastOf } from "@/lib/sure";
import type { VisitEditor } from "../panels/useVisitPanels";
import type { EditContext } from "./editContext";

export function newItems({
  names: { travelerId },
  page: { showOnAgenda },
  panels,
  saves: { commitEdit, repeated },
  notices: { setResult },
  open,
  words: { placement },
}: EditContext) {
  const saveItem = async (
    item: ItemDraft,
    editor: VisitEditor,
    { adjust, shown }: { adjust?: () => void; shown?: (id: ActivityId) => void } = {},
  ) => {
    const { base, next } = repeated({
      base: editor.base,
      next: applyItem(editor.base, item, editor.travelerId ?? travelerId),
    });
    const previous = new Set(agendaItems(base).map((row) => row.id));
    const occurrence = agendaItems(next).find((row) => !previous.has(row.id));
    const reveal = () => {
      open(null);
      if (occurrence) showOnAgenda(occurrence);
      else shown?.(lastOf(next.activities).id);
    };
    const saved = await commitEdit(next, base, {
      editor,
      adjust,
      afterShown: reveal,
      theirs: () => panels.discard(editor),
    });
    if (!saved) return saved;
    panels.sent(editor);
    setResult(occurrence ? placement(occurrence) : item.title + " · Saved");
  };
  return { saveItem };
}
