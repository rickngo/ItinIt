import { savedKind } from "@/lib/planning";
import { useState } from "react";
import { asId, type ItemDraft, newRow, type SavedActivity, type Trip } from "@/lib/model";
import type { FieldSource } from "./ActivityFields";
import { type Field, itemValues, problemWith, type Values, valuesToItem } from "./activityValues";
import type { ActivityEdits } from "./useActivityEdits";
import { keysOf } from "@/lib/keysOf";

export type ActivityDetails = {
  trip: Trip;
  activity: SavedActivity;
  values: Values;
  change: (changes: Partial<Values>) => void;
  isNew: boolean;
  wrong?: Field;
};

export function savedDetails(trip: Trip, activity: SavedActivity, edits: ActivityEdits): ActivityDetails {
  return {
    trip,
    activity,
    values: edits.values(activity),
    isNew: false,
    wrong: edits.draft(activity.id)?.invalid,
    change: (changes) => {
      const { category, ...rest } = changes;
      if (category !== undefined) edits.change(activity, "category", category, true);
      for (const field of keysOf(rest)) edits.change(activity, field, rest[field] ?? "", true);
    },
  };
}

export function draftDetails(
  trip: Trip,
  draft: ItemDraft,
  revise: (change: <Draft extends ItemDraft>(draft: Draft) => Draft) => void,
): ActivityDetails {
  return {
    trip,
    activity: { ...newRow(trip, asId(draft.id)), name: draft.title, kind: savedKind(draft.category) },
    values: itemValues(draft),
    isNew: true,
    change: (changes) =>
      revise((item) => ({
        ...item,
        ...valuesToItem({ ...itemValues(item), ...changes }),
        ...(changes.category !== undefined && { typed: true }),
      })),
  };
}

type DetailsDraft<Source> = {
  source: Source;
  commit: (leaving: boolean, last?: Partial<Values>) => boolean;
  error?: string;
  dirty: boolean;
};

export function useDetailsDraft(details: ActivityDetails): DetailsDraft<FieldSource>;
export function useDetailsDraft(details?: ActivityDetails): DetailsDraft<FieldSource | undefined>;
export function useDetailsDraft(details?: ActivityDetails): DetailsDraft<FieldSource | undefined> {
  const [changes, setChanges] = useState<Partial<Values>>({});
  const [problem, setProblem] = useState<{ message: string; field: Field }>();
  const source: FieldSource | undefined = details && {
    values: () => ({ ...details.values, ...changes }),
    change: (_, field, value) => {
      setProblem(undefined);
      setChanges((now) => ({
        ...now,
        [field]: value,
        ...(field === "category" ? { subcategory: "" } : {}),
      }));
    },
    draft: () => ({ invalid: problem?.field ?? details.wrong }),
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
