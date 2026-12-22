"use client";

import { LoaderCircle, TriangleAlert } from "lucide-react";
import type { Planner } from "./usePlanner";

/** Whether everything is saved, and what is keeping it. */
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
    recoveryFailed,
    saving,
  } = planner;
  const failed = edits.drafts.find((d) => d.error);
  const status = saving
    ? "Saving…"
    : recoveryFailed ||
        group.review?.error ||
        entry?.error ||
        failed ||
        panels.drafts.some((d) => d.failed) ||
        (overlay && failedEdit === overlay)
      ? "Not saved"
      : !online
        ? "Offline"
        : error
          ? "Check trip status"
          : interest.error
            ? "Check activity interest"
            : editing
              ? "Editing"
              : "Saved";

  const saveProblem = Boolean(
    !online ||
    error ||
    recoveryFailed ||
    group.review?.error ||
    entry?.error ||
    failed ||
    panels.drafts.some((d) => d.failed) ||
    interest.error ||
    (overlay && failedEdit === overlay),
  );
  return (
    <span
      className="save-state"
      role="status"
      data-problem={saveProblem}
      data-offline={status === "Offline"}
      data-hint={status}
    >
      {saving ? <LoaderCircle size={16} /> : saveProblem ? <TriangleAlert size={16} /> : null}
      <span className="save-state-message">{status}</span>
    </span>
  );
}
