"use client";

import { ColorEditor } from "../../ui/marks/CategoryColors";
import { GroupEdits } from "../../selection/GroupEdits";
import { message } from "../../ui/message";
import { ClashDialog } from "./ClashDialog";
import { EditQuestionDialog } from "./EditQuestions";
import { OverlayDialog } from "./OverlayDialog";
import type { Planner } from "../usePlanner";

export function PlannerDialogs({ planner }: { planner: Planner }) {
  const {
    answer,
    asking,
    baseColors,
    busy,
    clash,
    editColors,
    editingColors,
    group,
    overlay,
    persist,
    personalColors,
    saveColors,
    setError,
    setResult,
    skipParentWarning,
  } = planner;
  return (
    <>
      {group.review && (
        <GroupEdits
          selection={group}
          busy={busy}
          onSave={async (next, base, label, reviewed) => {
            await persist(next, false, base, { label, reviewed });
            group.cancel();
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
      {overlay && <OverlayDialog planner={planner} overlay={overlay} />}
      {clash && <ClashDialog {...clash} />}
      {asking && (
        <EditQuestionDialog
          key={asking.question.kind}
          question={asking.question}
          answer={answer}
          skipWarning={skipParentWarning}
          onError={(e) => setError({ text: message(e) })}
        />
      )}
    </>
  );
}
