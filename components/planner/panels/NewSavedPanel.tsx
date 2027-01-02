"use client";

import { draftDetails } from "../../library/activityDetails";
import { type ActivityWindow, PlaceToStayLines, IdeaLines } from "../../library/ActivityLines";
import { NewNameHeading, NewStayHeading } from "../../library/NameHeading";
import { useOpenWindow } from "../../ui/windows/useOpenWindow";
import type { Planner } from "../usePlanner";
import type { VisitEditor } from "./useVisitPanels";
import { DraftPanel, NameForm, useDraftSave } from "./DraftPanel";

export function NewSavedPanel({
  view,
  panels,
  saving,
  changes,
  library,
  editor,
}: Pick<Planner, "view" | "panels" | "saving" | "changes" | "library"> & { editor: VisitEditor }) {
  const { colors } = view;
  const { saveItem } = changes;
  const { added } = library;
  const { initial: draft, base } = editor;
  const placeToStay = draft.category === "stay";
  const noun = placeToStay ? "place to stay" : "activity";
  const window = useOpenWindow<ActivityWindow | "notes" | "times" | "price" | "cancellation">();
  const form = useDraftSave({ panels, saving }, editor, noun, window.name);
  const { busy } = form;
  const details = draftDetails(base, draft, (change) => panels.revise(editor, change));
  const title = draft.title.trim();
  const Lines = placeToStay ? PlaceToStayLines : IdeaLines;

  const submit = () =>
    void form.submit(
      () => (title ? "" : "Enter a name."),
      () => saveItem({ ...draft, title }, editor, { shown: placeToStay ? undefined : (id) => added([id]) }),
    );
  const name = (
    <NameForm submit={submit}>
      <input
        autoFocus
        required
        aria-label="Name"
        placeholder={placeToStay ? "Place to stay" : "Activity name"}
        autoComplete="off"
        value={draft.title}
        onChange={(event) => {
          form.clearError();
          details.change({ title: event.target.value });
        }}
      />
    </NameForm>
  );
  return (
    <DraftPanel
      panels={panels}
      editor={editor}
      label={"Add " + (title || noun)}
      title={
        placeToStay ? (
          <NewStayHeading subcategory={draft.subcategory} colors={colors}>
            {name}
          </NewStayHeading>
        ) : (
          <NewNameHeading draft={draft} colors={colors}>
            {name}
          </NewNameHeading>
        )
      }
      state={form}
      action={"Save " + noun}
      submit={submit}
    >
      <div className="detail-lines">
        <Lines details={details} window={window} disabled={busy} />
      </div>
    </DraftPanel>
  );
}
