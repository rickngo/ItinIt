"use client";

import { LoaderCircle, TriangleAlert } from "lucide-react";
import type { Planner } from "../usePlanner";

export function SaveState({ planner }: { planner: Planner }) {
  const {
    editing,
    edits,
    entry,
    error,
    failedEdit,
    group,
    interest,
    online,
    overlay,
    panels,
    recoveryDecision: [decision],
    saving,
  } = planner;
  const unsent =
    decision?.error ||
    group.review?.error ||
    entry?.error ||
    edits.drafts.some((draft) => draft.error) ||
    panels.drafts.some((draft) => draft.failed) ||
    (overlay && failedEdit === overlay);
  const problem = unsent
    ? "Not saved"
    : !online
      ? "Offline"
      : error
        ? "Check trip status"
        : interest.error && "Check activity interest";
  const status = saving ? "Saving…" : problem || (editing ? "Editing" : "Saved");
  return (
    <span
      className="save-state"
      role="status"
      data-problem={!!problem}
      data-offline={status === "Offline"}
      data-hint={status}
    >
      {saving ? <LoaderCircle size={16} /> : problem ? <TriangleAlert size={16} /> : null}
      <span className="save-state-message">{status}</span>
    </span>
  );
}
