import type { AgendaItem, ItemDraft, Trip } from "@/lib/model";
import type { Adding } from "../../adding/adding";
import { message } from "../../ui/message";
import type { useVisitEdits } from "../saving/useVisitEdits";
import type { PlannerTab } from "../usePlanner";
import type { panelOpeners } from "./panelOpeners";
import type { usePanelFocus } from "./usePanelFocus";
import type { useVisitPanels, VisitEditor } from "./useVisitPanels";

export function addingTo({
  trip,
  entries,
  travelerId,
  tab,
  panels,
  panelFocus,
  openers: { show },
  visits: { addQuick, move, saveItem },
  added,
  paused,
}: {
  trip: Trip;
  entries: AgendaItem[];
  travelerId: string;
  tab: PlannerTab;
  panels: ReturnType<typeof useVisitPanels>;
  panelFocus: ReturnType<typeof usePanelFocus>;
  openers: ReturnType<typeof panelOpeners>;
  visits: ReturnType<typeof useVisitEdits>;
  added: (id: string) => void;
  paused: (id: string) => void;
}): Adding {
  const editorOf = (initial: ItemDraft, base: Trip): VisitEditor => ({
    kind: "item",
    initial,
    base,
    fresh: true,
    dirty: true,
    travelerId,
    fromAgenda: tab === "agenda",
  });
  async function save(draft: ItemDraft, base: Trip) {
    const editor = panels.keep(editorOf(draft, base));
    const reopen = () => {
      panels.sent(editor);
      show({ ...editorOf(draft, base), ...answer });
    };
    const answer: { open?: "when" } = {};
    try {
      const saved = await saveItem(draft, editor, {
        adjust: () => {
          answer.open = "when";
        },
        shown: added,
      });
      if (saved === false) reopen();
    } catch (e) {
      panelFocus.focusNext("retry");
      panels.update(editor, {
        failed: true,
        problem: message(e, `Couldn’t save this ${draft.date ? "visit" : "activity"}. Try again.`),
      });
    }
  }
  return {
    trip,
    entries,
    travelerId,
    plan: (id, day, time, parentId) => void move(id, day, time, parentId, "drag"),
    quick: (day, time, name, parentId) => void addQuick(day, time, name, parentId),
    save: (draft, base) => void save(draft, base),
    openDetails: (draft, base, entered) => show({ ...editorOf(draft, base), dirty: entered }),
    pause: (draft, base) => {
      const { initial } = panels.keep(editorOf(draft, base));
      paused(initial.id);
    },
  };
}
