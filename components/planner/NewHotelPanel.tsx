"use client";

import { useState } from "react";
import { draftDetails } from "../library/activityDetails";
import { type ActivityWindow, HotelLines } from "../library/ActivityLines";
import { NewStayHeading } from "../library/NameHeading";
import { PanelHeader } from "../library/PanelHeader";
import { useOpenWindow } from "../ui/DetailLine";
import { message } from "../ui/message";
import { focusNewName } from "./pageFocus";
import type { Planner } from "./usePlanner";
import type { VisitEditor } from "./useVisitPanels";

/** A new hotel to save, without any nights yet. The same lines as later, kept as a draft until then. */
export function NewHotelPanel({
  planner,
  editor,
  close,
  cancel,
}: {
  planner: Planner;
  editor: VisitEditor;
  close: () => void;
  cancel: () => void;
}) {
  const { colors, disabled, panelFocus, panels, saveItem } = planner;
  const { initial: draft, base } = editor;
  const [error, setError] = useState("");
  const window = useOpenWindow<ActivityWindow | "notes" | "times">();
  const details = draftDetails(base, draft, (change) => panels.revise(editor, change));
  const busy = disabled || !!editor.saving;
  const title = draft.title.trim();

  async function submit() {
    // A window that is still open has something to correct.
    if (busy || window.name) return;
    setError(title ? "" : "Enter a name.");
    if (!title) return focusNewName();
    try {
      await saveItem({ ...draft, title }, editor);
    } catch (e) {
      setError(message(e, "Couldn’t save this hotel. Try again."));
      panelFocus.focusNext("retry");
      panels.update(editor, { failed: true });
    }
  }
  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-label={"Add " + (title || "hotel")}
      hidden={editor !== panels.active}
      className="activity-panel visit-panel"
    >
      <PanelHeader
        title={
          <NewStayHeading colors={colors}>
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
            >
              <input
                autoFocus
                required
                aria-label="Name"
                placeholder="Hotel or place to stay"
                autoComplete="off"
                value={draft.title}
                onChange={(event) => {
                  setError("");
                  details.change({ title: event.target.value });
                }}
              />
            </form>
          </NewStayHeading>
        }
        close={close}
        dirty={editor.dirty}
        disabled={busy}
      />
      <div className="form" aria-busy={busy}>
        <div className="panel-inputs">
          <div className="detail-lines">
            <HotelLines details={details} window={window} disabled={busy} />
          </div>
        </div>
        <footer>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button
            type="button"
            className="outline-new"
            disabled={busy}
            onClick={cancel}
            data-hint={editor.dirty ? "Discard unsaved changes" : undefined}
          >
            Cancel
          </button>
          <button type="button" className="primary" disabled={busy} onClick={() => void submit()}>
            {editor.saving ? "Saving…" : "Save hotel"}
          </button>
        </footer>
      </div>
    </section>
  );
}
