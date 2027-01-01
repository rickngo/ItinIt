import type { ItemId } from "@/lib/model";
import type { ActivityEdits } from "../../library/useActivityEdits";
import { useEscape } from "../../ui/hooks/useListener";
import type { PlannerTab } from "../usePage";
import type { usePanelFocus } from "./usePanelFocus";
import type { useVisitPanels, VisitEditor } from "./useVisitPanels";

export function usePanelClose({
  panels,
  panelFocus,
  edits,
  tab,
  busy,
  escape,
  paused,
}: {
  panels: ReturnType<typeof useVisitPanels>;
  panelFocus: ReturnType<typeof usePanelFocus>;
  edits: ActivityEdits;
  tab: PlannerTab;
  busy: boolean;
  escape: boolean;
  paused: (id: ItemId) => void;
}) {
  const { active, panel } = panels;
  function cancel(editor: VisitEditor) {
    const { activityId } = editor.initial;
    panels.discard(editor);
    panelFocus.leave(editor, activityId && edits.find(activityId)?.id);
  }
  function close() {
    if (busy) return;
    if (active && !active.dirty) return cancel(active);
    panels.switchTo();
    if (active) {
      paused(active.initial.id);
      panelFocus.focusNext("resume");
    } else if (panel?.kind === "stay" && tab === "stay") panelFocus.leaveStay();
    else if (panel?.kind === "transport" && tab === "transport")
      panelFocus.focusNext({ transport: panel.id });
  }
  useEscape(close, escape, "window");
  return { cancel, close };
}
