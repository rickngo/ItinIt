"use client";

import { CloudConflictError } from "@/lib/cloud";
import type { Trip } from "@/lib/model";
import { EditConflict } from "@/lib/planning";
import { saveError } from "../ui/saveError";
import { ActivityChangesForm, type EditProps } from "./ActivityChangesForm";
import { PlanChanges } from "./PlanChanges";
import type { Selection } from "./selection";

export function GroupEdits({
  selection,
  review: { task, ids, base, error = "", conflict },
  busy,
  onSave,
}: {
  selection: Selection;
  review: NonNullable<Selection["review"]>;
  busy: boolean;
  onSave: (next: Trip, base: Trip, label: string, guard: string[]) => Promise<void>;
}) {
  const props: EditProps = {
    base,
    ids,
    busy: busy || !!conflict,
    close: () => {
      if (!busy) {
        if (conflict) selection.finish();
        else selection.close();
      }
    },
    error,
    save: async (next, label, guard) => {
      selection.failure();
      try {
        await onSave(next, base, label, guard);
      } catch (e) {
        if (e instanceof CloudConflictError || e instanceof EditConflict)
          selection.failure(
            "Another traveler changed this plan. Cancel and select again to review the latest version.",
            true,
          );
        else selection.failure(saveError(e));
      }
    },
  };
  return (
    <div
      onChangeCapture={() => {
        if (error && !conflict) selection.failure();
      }}
    >
      {task === "edit" ? <ActivityChangesForm {...props} /> : <PlanChanges task={task} {...props} />}
    </div>
  );
}
