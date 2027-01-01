"use client";

import { DraftNotice } from "../drafts/DraftNotice";
import { PausedDrafts } from "../drafts/PausedDrafts";
import type { Planner } from "../usePlanner";
import { NewTransportPanel } from "./NewTransportPanel";
import { NewSavedPanel } from "./NewSavedPanel";
import { NewStayPanel } from "./NewStayPanel";
import { NewVisitPanel } from "./NewVisitPanel";
import type { VisitEditor } from "./useVisitPanels";

type Props = Pick<
  Planner,
  "view" | "panels" | "openers" | "saving" | "changes" | "library" | "interest" | "drafts"
>;

function EditorPanel({
  view,
  panels,
  openers,
  saving,
  changes,
  library,
  interest,
  editor,
}: Omit<Props, "drafts"> & { editor: VisitEditor }) {
  const { category, date } = editor.initial;
  const shared = { view, panels, saving, changes, editor };
  if (category === "transport") return <NewTransportPanel {...shared} />;
  if (!date) return <NewSavedPanel {...shared} library={library} />;
  if (category === "stay") return <NewStayPanel {...shared} library={library} />;
  return <NewVisitPanel {...shared} library={library} openers={openers} interest={interest} />;
}

export function EditorPanels({ drafts, ...shared }: Props) {
  const { active, sessions } = shared.panels;
  return sessions.map((editor) => (
    <PausedDrafts.Provider
      key={editor.base.id + "/" + editor.initial.id + "/" + editor.serial}
      value={editor === active ? <DraftNotice drafts={drafts} /> : null}
    >
      <EditorPanel {...shared} editor={editor} />
    </PausedDrafts.Provider>
  ));
}
