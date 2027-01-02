"use client";

import { ColorEditor } from "../../ui/marks/CategoryColors";
import { GroupEdits } from "../../selection/GroupEdits";
import { message } from "../../ui/message";
import { ClashDialog } from "./ClashDialog";
import { EditQuestionDialog } from "./EditQuestions";
import { FeedbackDialog } from "./FeedbackDialog";
import { OverlayDialog } from "./OverlayDialog";
import type { Planner } from "../usePlanner";

export function PlannerDialogs({
  group,
  palette,
  ...shared
}: Pick<
  Planner,
  | "app"
  | "view"
  | "page"
  | "group"
  | "panels"
  | "dialogs"
  | "saves"
  | "saving"
  | "travelers"
  | "notices"
  | "palette"
>) {
  const { dialogs, notices, saves, saving } = shared;
  const { editColors, editingColors, overlay } = dialogs;
  const { answer, persist, skipParentWarning } = saves;
  const { asking, busy, clash } = saving;
  const { setNotice, setResult } = notices;
  const { baseColors, personalColors, saveColors } = palette;
  return (
    <>
      {group.review && (
        <GroupEdits
          selection={group}
          review={group.review}
          busy={busy}
          onSave={async (next, base, label, reviewed) => {
            await persist(next, base, { label, reviewed });
            group.finish();
            setResult(label + " · Saved");
          }}
        />
      )}
      {editingColors && (
        <ColorEditor
          colors={personalColors}
          baseColors={baseColors}
          onClose={() => editColors(false)}
          onSave={(next) => {
            saveColors(next);
          }}
        />
      )}
      {overlay && <OverlayDialog {...shared} overlay={overlay} />}
      {clash && <ClashDialog {...clash} />}
      {asking && (
        <EditQuestionDialog
          key={asking.question.kind}
          question={asking.question}
          answer={answer}
          skipWarning={skipParentWarning}
          onError={(e) => setNotice(message(e))}
        />
      )}
      <FeedbackDialog {...shared} />
    </>
  );
}
