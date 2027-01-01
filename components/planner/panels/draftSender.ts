import type { ItemId } from "@/lib/model";
import { message } from "../../ui/message";
import type { panelOpeners } from "./panelOpeners";
import type { usePanelFocus } from "./usePanelFocus";
import type { useVisitPanels, VisitEditor } from "./useVisitPanels";

export function draftSender({
  panels,
  panelFocus,
  openDraft,
  paused,
}: {
  panels: ReturnType<typeof useVisitPanels>;
  panelFocus: ReturnType<typeof usePanelFocus>;
  openDraft: ReturnType<typeof panelOpeners>["openDraft"];
  paused: (id: ItemId) => void;
}) {
  async function send(
    draft: VisitEditor,
    noun: string,
    save: (editor: VisitEditor, reopenWith: (changes: Partial<VisitEditor>) => void) => Promise<unknown>,
  ) {
    const editor = panels.keep(draft);
    let reopened = draft;
    try {
      const saved = await save(editor, (changes) => {
        reopened = { ...draft, ...changes };
      });
      if (saved !== false) return;
      panels.sent(editor);
      openDraft(reopened);
    } catch (e) {
      panelFocus.focusNext("retry");
      panels.update(editor, {
        failed: true,
        problem: message(e, `Couldn’t save this ${noun}. Try again.`),
      });
    }
  }
  function pause(draft: VisitEditor) {
    paused(panels.keep(draft).initial.id);
  }
  return { send, pause };
}
export type DraftSender = ReturnType<typeof draftSender>;
