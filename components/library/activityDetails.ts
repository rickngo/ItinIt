import { useState } from "react";
import { type ItemDraft, newRow, type SavedActivity, type Trip } from "@/lib/model";
import { typeMissing } from "../ui/items";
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
  isNew: boolean;
  untyped: boolean;
  wrong?: Field;
};

export function savedDetails(trip: Trip, activity: SavedActivity, edits: ActivityEdits): ActivityDetails {
  return {
    trip,
    activity,
    values: edits.values(activity),
    isNew: false,
    untyped: false,
    wrong: edits.draft(activity.id)?.invalid,
    change: (changes) => {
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
    isNew: true,
    untyped: typeMissing(draft),
    change: (changes) =>
      revise((item) => ({
        ...item,
        ...valuesToItem({ ...itemValues(item), ...changes }),
        ...(changes.category !== undefined && { typed: true }),
      })),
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
  function commit(leaving: boolean, last: Partial<Values> = {}) {
    const all = { ...changes, ...last };
    if (!details || !Object.keys(all).length) return true;
    const wrong = problemWith(details.activity.kind, { ...details.values, ...all }, all);
    if (wrong && !(leaving && !details.isNew)) {
      setProblem(wrong);
      return false;
    }
    details.change(all);
    return true;
  }
  return { source, commit, error: problem?.message, dirty: Object.keys(changes).length > 0 };
}
