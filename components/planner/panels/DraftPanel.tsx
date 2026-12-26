"use client";

import { type ReactNode, useEffect, useState } from "react";
import { PanelHeader } from "../../library/PanelHeader";
import { message } from "../../ui/message";
import { detailWindowOpen, focusNewName, focusVisitField } from "../pageFocus";
import { cancelDraft, closePanel } from "./usePanelClose";
import type { Planner } from "../usePlanner";
import type { VisitEditor } from "./useVisitPanels";

export type DraftPanelProps = {
  planner: Planner;
  editor: VisitEditor;
};

export function useDraftSave(
  { busy: planning, panelFocus, panels }: Planner,
  editor: VisitEditor,
  noun: string,
  openWindow?: string,
) {
  const [found, setFound] = useState<string>();
  const error = found ?? editor.problem ?? "";
  const busy = planning || !!editor.saving;
  async function save(check: () => string, send: () => Promise<unknown>) {
    if (busy) return;
    const wrong = check();
    setFound(wrong);
    if (wrong) return focusNewName();
    try {
      await send();
    } catch (e) {
      setFound(message(e, `Couldn’t save this ${noun}. Try again.`));
      panelFocus.focusNext("retry");
      panels.update(editor, { failed: true });
    }
  }
  const submit: typeof save = async (check, send) => {
    if (!openWindow) await save(check, send);
  };
  return { busy, error, clearError: () => setFound(""), save, submit };
}

export function useFirstField() {
  useEffect(() => {
    if (!detailWindowOpen()) focusVisitField();
  }, []);
}

export function NameForm({ submit, children }: { submit: () => void; children: ReactNode }) {
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {children}
    </form>
  );
}

export function DraftPanel({
  planner,
  editor,
  label,
  title,
  state: { busy, error },
  action,
  placing,
  submit,
  problem,
  beside,
  children,
}: DraftPanelProps & {
  label: string;
  title: ReactNode;
  state: { busy: boolean; error: string };
  action: string;
  placing?: boolean;
  submit: () => void;
  problem?: ReactNode;
  beside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-label={label}
      hidden={editor !== planner.panels.active}
      className="activity-panel visit-panel"
    >
      <PanelHeader title={title} close={() => closePanel(planner)} dirty={editor.dirty} disabled={busy} />
      <div className="form" aria-busy={busy}>
        <div className="panel-inputs">{children}</div>
        <footer>
          {problem}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button
            type="button"
            className="outline-new"
            disabled={busy}
            onClick={() => cancelDraft(planner, editor)}
            data-hint={editor.dirty ? "Discard unsaved changes" : undefined}
          >
            Cancel
          </button>
          <button
            type="button"
            className="primary"
            style={placing ? { visibility: "hidden" } : undefined}
            disabled={busy}
            onClick={submit}
          >
            {editor.saving ? "Saving…" : action}
          </button>
        </footer>
      </div>
      {beside}
    </section>
  );
}
