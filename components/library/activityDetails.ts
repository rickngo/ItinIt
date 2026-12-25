import { useState } from "react";
import { type ItemDraft, newRow, type SavedActivity, type Trip } from "@/lib/model";
import type { FieldSource } from "./ActivityFields";
import {
  type ActivityEdits,
  type Field,
  itemValues,
  problemWith,
  type Values,
  valuesToItem,
} from "./useActivityEdits";

export type ActivityDetails = {
  trip: Trip;
  activity: SavedActivity;
  values: Values;
  change: (changes: Partial<Values>) => void;
  keepsMistakes: boolean;
  wrong?: Field;
};

export function savedDetails(trip: Trip, activity: SavedActivity, edits: ActivityEdits): ActivityDetails {
  return {
    trip,
    activity,
    values: edits.values(activity),
    keepsMistakes: true,
    wrong: edits.draft(activity.id)?.invalid,
    change: (changes) => {
      // A new category clears the subcategory, so that one comes first.
      const { category, ...rest } = changes;
      if (category !== undefined) edits.change(activity, "category", category, true);
      for (const [field, value] of Object.entries(rest)) edits.change(activity, field as Field, value, true);
    },
  };
}

export function draftDetails(
  trip: Trip,
  draft: ItemDraft,
  revise: (change: (draft: ItemDraft) => ItemDraft) => void,
): ActivityDetails {
  return {
    trip,
    activity: { ...newRow(trip, draft.id), name: draft.title, regionId: null, kind: draft.category },
    values: itemValues(draft),
    keepsMistakes: false,
    change: (changes) =>
      revise((item) => ({ ...item, ...valuesToItem({ ...itemValues(item), ...changes }) })),
  };
}

export function useDetailsDraft(details?: ActivityDetails) {
  const [changes, setChanges] = useState<Partial<Values>>({});
  const [problem, setProblem] = useState<{ message: string; field: Field }>();
  const source: FieldSource = {
    values: () => ({ ...details!.values, ...changes }),
    change: (_, field, value) => {
      setProblem(undefined);
      setChanges((now) => ({
        ...now,
        [field]: value,
        ...(field === "category" ? { subcategory: "" } : {}),
      }));
    },
    draft: () => ({ invalid: problem?.field ?? details!.wrong }),
  };
  function commit(leaving: boolean) {
    if (!details || !Object.keys(changes).length) return true;
    const wrong = problemWith(details.activity.kind, { ...details.values, ...changes }, changes);
    if (wrong && !(leaving && details.keepsMistakes)) {
      setProblem(wrong);
      return false;
    }
    details.change(changes);
    return true;
  }
  return { source, commit, error: problem?.message, dirty: Object.keys(changes).length > 0 };
}
