"use client";

import { Check, LoaderCircle, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { AllSaved } from "../../ui/windows/DetailLine";
import type { Planner } from "../usePlanner";

export function SaveState({ planner }: { planner: Planner }) {
  const { editing, edits, error, failedEdit, group, interest, online, overlay, panels, saving } = planner;
  const [decision] = planner.recoveryDecision;
  const unsent =
    decision?.error ||
    group.review?.error ||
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

function panelStatus({ edits, entered, failing, online, saving }: Planner) {
  const unsent = failing || edits.drafts.some((draft) => draft.error);
  const problem = unsent ? "Not saved" : !online && "Offline";
  const status = saving ? "Saving…" : problem || (entered || edits.drafts.length ? "Editing" : "Saved");
  return { problem, status };
}

export function MarksSaved({ planner, children }: { planner: Planner; children: ReactNode }) {
  return <AllSaved value={panelStatus(planner).status === "Saved"}>{children}</AllSaved>;
}

export function PanelStatus({ planner }: { planner: Planner }) {
  const { problem, status } = panelStatus(planner);
  const { saving } = planner;
  const Icon = saving ? LoaderCircle : problem ? TriangleAlert : status === "Saved" ? Check : undefined;
  return (
    <span className="panel-status" data-problem={!!problem && !saving}>
      {Icon && <Icon size={16} aria-hidden="true" />}
      {status}
    </span>
  );
}
