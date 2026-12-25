"use client";

import { draftDetails } from "../../library/activityDetails";
import { type ActivityWindow, HotelLines } from "../../library/ActivityLines";
import { NewStayHeading } from "../../library/NameHeading";
import { useOpenWindow } from "../../ui/windows/DetailLine";
import { DraftPanel, type DraftPanelProps, NameForm, useDraftSave } from "./DraftPanel";

export function NewHotelPanel(props: DraftPanelProps) {
  const { planner, editor } = props;
  const { colors, panels, saveItem } = planner;
  const { initial: draft, base } = editor;
  const window = useOpenWindow<ActivityWindow | "notes" | "times">();
  const form = useDraftSave(planner, editor, "hotel", window.name);
  const { busy } = form;
  const details = draftDetails(base, draft, (change) => panels.revise(editor, change));
  const title = draft.title.trim();

  const submit = () =>
    void form.submit(
      () => (title ? "" : "Enter a name."),
      () => saveItem({ ...draft, title }, editor),
    );
  return (
    <DraftPanel
      {...props}
      label={"Add " + (title || "hotel")}
      title={
        <NewStayHeading colors={colors}>
          <NameForm submit={submit}>
            <input
              autoFocus
              required
              aria-label="Name"
              placeholder="Hotel or place to stay"
              autoComplete="off"
              value={draft.title}
              onChange={(event) => {
                form.clearError();
                details.change({ title: event.target.value });
              }}
            />
          </NameForm>
        </NewStayHeading>
      }
      state={form}
      action="Save hotel"
      submit={submit}
    >
      <div className="detail-lines">
        <HotelLines details={details} window={window} disabled={busy} />
      </div>
    </DraftPanel>
  );
}
