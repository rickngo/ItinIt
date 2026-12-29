"use client";

import { Check, LoaderCircle, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { AllSaved } from "../../ui/windows/DetailLine";
import type { SaveStatus } from "./saveStatus";

export function SaveState({ status: { problem, saving, words } }: { status: SaveStatus }) {
  return (
    <span
      className="save-state"
      role="status"
      data-problem={!!problem}
      data-offline={words === "Offline"}
      data-hint={words}
    >
      {saving ? <LoaderCircle size={16} /> : problem ? <TriangleAlert size={16} /> : null}
      <span className="save-state-message">{words}</span>
    </span>
  );
}

export function MarksSaved({ status, children }: { status: SaveStatus; children: ReactNode }) {
  return <AllSaved value={status.words === "Saved"}>{children}</AllSaved>;
}

export function PanelStatus({ status: { problem, saving, words } }: { status: SaveStatus }) {
  const Icon = saving ? LoaderCircle : problem ? TriangleAlert : words === "Saved" ? Check : undefined;
  return (
    <span className="panel-status" data-problem={!!problem && !saving}>
      {Icon && <Icon size={16} aria-hidden="true" />}
      {words}
    </span>
  );
}
