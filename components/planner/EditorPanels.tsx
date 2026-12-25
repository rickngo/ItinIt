"use client";

import { DraftNotice } from "./DraftNotice";
import { NewJourneyPanel } from "./NewJourneyPanel";
import { NewHotelPanel } from "./NewHotelPanel";
import { NewStayPanel } from "./NewStayPanel";
import { NewVisitPanel } from "./NewVisitPanel";
import { PausedDrafts } from "./PausedDrafts";
import type { Planner } from "./usePlanner";

/** The open form beside the section, and the unsaved ones that wait out of sight. */
export function EditorPanels({ planner }: { planner: Planner }) {
  const { edits, panelFocus, panels, setResumeId } = planner;
  return panels.sessions.map((editor) => {
    const { initial, base } = editor;
    const cancel = () => {
      panels.discard(editor);
      panelFocus.leave(editor, initial.activityId && edits.find(initial.activityId)?.id);
    };
    const close = () => {
      if (!editor.dirty) return cancel();
      panels.switchTo();
      setResumeId(initial.id);
      panelFocus.focusNext("resume");
    };
    const Panel =
      initial.category === "transport"
        ? NewJourneyPanel
        : initial.category === "hotel"
          ? initial.date
            ? NewStayPanel
            : NewHotelPanel
          : NewVisitPanel;
    return (
      <PausedDrafts.Provider
        key={base.id + "/" + initial.id + "/" + editor.serial}
        value={editor === panels.active ? <DraftNotice planner={planner} /> : null}
      >
        <Panel planner={planner} editor={editor} close={close} cancel={cancel} />
      </PausedDrafts.Provider>
    );
  });
}
