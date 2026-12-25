"use client";

import { DraftNotice } from "../drafts/DraftNotice";
import { NewJourneyPanel } from "./NewJourneyPanel";
import { NewSavedPanel } from "./NewSavedPanel";
import { NewStayPanel } from "./NewStayPanel";
import { NewVisitPanel } from "./NewVisitPanel";
import { PausedDrafts } from "../drafts/PausedDrafts";
import type { Planner } from "../usePlanner";

export function EditorPanels({ planner }: { planner: Planner }) {
  const { panels } = planner;
  return panels.sessions.map((editor) => {
    const { initial, base } = editor;
    const Panel =
      initial.category === "transport"
        ? NewJourneyPanel
        : !initial.date
          ? NewSavedPanel
          : initial.category === "hotel"
            ? NewStayPanel
            : NewVisitPanel;
    return (
      <PausedDrafts.Provider
        key={base.id + "/" + initial.id + "/" + editor.serial}
        value={editor === panels.active ? <DraftNotice planner={planner} /> : null}
      >
        <Panel planner={planner} editor={editor} />
      </PausedDrafts.Provider>
    );
  });
}
