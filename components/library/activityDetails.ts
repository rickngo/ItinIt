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

/** What is known about an activity itself, whichever visit it is looked at from. */
export type ActivityDetails = {
  trip: Trip;
  activity: SavedActivity;
  values: Values;
  change: (changes: Partial<Values>) => void;
  /** A wrong value waits here with its error, so that it can be corrected later. */
  keepsMistakes: boolean;
  wrong?: Field;
};

/** The details of a saved activity, which save by themselves. */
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

/** What is entered about an activity that doesn’t exist yet, which stays in its draft. */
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

/** What a window changes about an activity, until it is done. */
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
  /** Hands the changes over, unless one is wrong and has to be corrected here. */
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
