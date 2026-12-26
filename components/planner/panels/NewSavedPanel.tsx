"use client";

import { draftDetails } from "../../library/activityDetails";
import { type ActivityWindow, HotelLines, IdeaLines } from "../../library/ActivityLines";
import { NewNameHeading, NewStayHeading } from "../../library/NameHeading";
import { typeMissing } from "../../ui/items";
import { useOpenWindow } from "../../ui/windows/DetailLine";
import { DraftPanel, type DraftPanelProps, NameForm, requireType, useDraftSave } from "./DraftPanel";
import { useTypesAfterName } from "./useTypesAfterName";

export function NewSavedPanel(props: DraftPanelProps) {
  const { planner, editor } = props;
  const { added, colors, panels, saveItem } = planner;
  const { initial: draft, base } = editor;
  const hotel = draft.category === "hotel";
  const noun = hotel ? "hotel" : "activity";
  const window = useOpenWindow<ActivityWindow | "notes" | "times">(
    typeMissing(draft) && draft.title.trim() ? "type" : undefined,
  );
  const types = useTypesAfterName(window);
  const form = requireType(
    useDraftSave(planner, editor, noun, window.name === "type" ? undefined : window.name),
    typeMissing(draft) ? () => window.open("type") : undefined,
  );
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
    <NameForm submit={() => types.entered(!!title && typeMissing(draft), submit)}>
      <input
        autoFocus
        required
        aria-label="Name"
        placeholder={hotel ? "Hotel or place to stay" : "Activity name"}
        autoComplete="off"
        value={draft.title}
        onBlur={() => types.left(!!title && typeMissing(draft))}
        onChange={(event) => {
          form.clearError();
          details.change({ title: event.target.value });
        }}
      />
    </NameForm>
  );
  return (
    <DraftPanel
      {...props}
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
