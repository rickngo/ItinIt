import { useEffect, useEffectEvent } from "react";
import { windowInFront } from "../ui/openWindows";
import type { Planner } from "./usePlanner";
import type { VisitEditor } from "./useVisitPanels";

export function cancelDraft({ edits, panelFocus, panels }: Planner, editor: VisitEditor) {
  const { activityId } = editor.initial;
  panels.discard(editor);
  panelFocus.leave(editor, activityId && edits.find(activityId)?.id);
}

/** Closes the side panel that is open, whatever it shows. A new item with changes stays as a draft. */
export function closePanel(planner: Planner) {
  const { disabled, panel, panelFocus, panels, setResumeId, tab } = planner;
  const editor = panels.active;
  if (disabled) return;
  if (editor && !editor.dirty) return cancelDraft(planner, editor);
  panels.switchTo();
  if (editor) {
    setResumeId(editor.initial.id);
    panelFocus.focusNext("resume");
  } else if (panel?.kind === "stay" && tab === "hotel") panelFocus.leaveStay();
  else if (panel?.kind === "journey" && tab === "transport") panelFocus.focusNext({ journeyId: panel.id });
}

export function usePanelEscape(planner: Planner) {
  const escape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    if (planner.sideOpen && !planner.group.active && !windowInFront()) closePanel(planner);
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => escape(event);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);
}
