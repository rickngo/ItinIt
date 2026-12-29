"use client";

import { draftDetails } from "../../library/activityDetails";
import { type ActivityWindow, HotelLines, IdeaLines } from "../../library/ActivityLines";
import { NewNameHeading, NewStayHeading } from "../../library/NameHeading";
import { useOpenWindow } from "../../ui/windows/DetailLine";
import type { Planner } from "../usePlanner";
import type { VisitEditor } from "./useVisitPanels";
import { DraftPanel, NameForm, useDraftSave } from "./DraftPanel";

export function NewSavedPanel({
  view,
  panels,
  saves,
  changes,
  library,
  editor,
}: Pick<Planner, "view" | "panels" | "saves" | "changes" | "library"> & { editor: VisitEditor }) {
  const { colors } = view;
  const { saveItem } = changes;
  const { added } = library;
  const { initial: draft, base } = editor;
  const hotel = draft.category === "hotel";
  const noun = hotel ? "hotel" : "activity";
  const window = useOpenWindow<ActivityWindow | "notes" | "times">();
  const form = useDraftSave({ panels, saves }, editor, noun, window.name);
  const { busy } = form;
  const details = draftDetails(base, draft, (change) => panels.revise(editor, change));
  const title = draft.title.trim();
  const Lines = hotel ? HotelLines : IdeaLines;

  const submit = () =>
    void form.submit(
      () => (title ? "" : "Enter a name."),
      () => saveItem({ ...draft, title }, editor, { shown: hotel ? undefined : added }),
    );
  const name = (
    <NameForm submit={submit}>
      <input
        autoFocus
        required
        aria-label="Name"
        placeholder={hotel ? "Hotel or place to stay" : "Activity name"}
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
        hotel ? (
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
