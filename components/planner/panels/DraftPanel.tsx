"use client";

import { type ReactNode, useEffect, useState } from "react";
import { PanelHeader } from "../../library/PanelHeader";
import { message } from "../../ui/message";
import { detailWindowOpen, focusNewName, focusVisitField } from "../pageFocus";
import type { Planner } from "../usePlanner";
import type { VisitEditor } from "./useVisitPanels";

export function useDraftSave(
  { panels, panels: { panelFocus }, saving: { busy: planning } }: Pick<Planner, "panels" | "saving">,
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
  panels,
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
}: Pick<Planner, "panels"> & {
  editor: VisitEditor;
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
      hidden={editor !== panels.active}
      className="sheet activity-panel visit-panel"
    >
      <PanelHeader title={title} close={panels.close} dirty={editor.dirty} disabled={busy} />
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
            onClick={() => panels.cancel(editor)}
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
