"use client";

import { useState } from "react";
import { formatDate, type ItemDraft } from "@/lib/model";
import { savedDetails } from "../library/activityDetails";
import { EditProblem } from "../library/ActivityFields";
import { NameHeading, NewNameHeading } from "../library/NameHeading";
import { PanelHeader } from "../library/PanelHeader";
import { useOpenWindow } from "../ui/DetailLine";
import { lookOf } from "../ui/items";
import { message } from "../ui/message";
import { SuggestField } from "../ui/SuggestField";
import { useNewVisit } from "../visits/useNewVisit";
import { VisitLines, type VisitWindowName } from "../visits/VisitLines";
import { focusNewName } from "./pageFocus";
import type { Planner } from "./usePlanner";
import type { VisitEditor } from "./useVisitPanels";

/** Something new for the itinerary. The same lines as later, kept as a draft until it is added. */
export function NewVisitPanel({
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
  const { colors, disabled, edit, edits, panelFocus, panels, renderInterest, saveItem, travelerId, trip } =
    planner;
  const { initial: draft, base } = editor;
  const quick = !!draft.itineraryOnly;
  const [hasName] = useState(!!draft.activityId || (quick && !!draft.title));
  const [error, setError] = useState("");
  const revise = (change: (item: ItemDraft) => ItemDraft) => panels.revise(editor, change);
  const window = useOpenWindow<VisitWindowName>(editor.open);
  const visit = useNewVisit(trip, draft, revise);
  const [opened, openOption] = useState<string>();
  const option = draft.options?.find((o) => o.id === opened);
  const about = draft.options ? option?.id : draft.activityId;
  const activity = about ? edits.find(about) : undefined;
  const details = quick
    ? undefined
    : activity
      ? savedDetails(trip, activity, edits)
      : draft.options
        ? undefined
        : visit.details;
  const busy = disabled || !!editor.saving;

  async function submit() {
    // A window that is still open has something to correct.
    if (busy || window.name) return;
    const item = visit.settle(draft);
    const wrong = !item.title.trim()
      ? "Enter a name."
      : visit.unclear
        ? "Choose the saved activity you mean."
        : "";
    setError(wrong);
    if (wrong) return focusNewName();
    try {
      await saveItem({ ...item, title: item.title.trim(), kind: item.time ? "visit" : "idea" }, editor, () =>
        window.open("when"),
      );
    } catch (e) {
      setError(message(e, "Couldn’t save this visit. Try again."));
      panelFocus.focusNext("retry");
      panels.update(editor, { failed: true });
    }
  }
  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-label={"Add " + (draft.title.trim() || (quick ? "quick item" : "activity"))}
      hidden={editor !== panels.active}
      className="activity-panel visit-panel"
    >
      <PanelHeader
        title={
          hasName || option ? (
            <NameHeading
              key={option?.id}
              name={details?.values.title.trim() || option?.title || draft.title}
              kind={activity && !quick ? activity.kind : lookOf(draft)}
              subcategory={activity ? activity.subcategory : draft.subcategory}
              colors={colors}
              disabled={busy}
              rename={(name) => {
                if (activity) edits.change(activity, "title", name, true);
                if (!option) revise((item) => ({ ...item, title: name.trim() || item.title }));
                else if (name.trim())
                  revise((item) => ({
                    ...item,
                    options: item.options!.map((o) =>
                      o.id === option.id ? { ...o, title: name.trim() } : o,
                    ),
                  }));
              }}
            />
          ) : (
            <NewNameHeading quick={quick}>
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  void submit();
                }}
              >
                <SuggestField
                  label="Name"
                  placeholder={draft.options ? "Group lunch" : quick ? "Quick item name" : "Activity name"}
                  value={draft.title}
                  options={visit.matches}
                  autoFocus
                  onType={(name) => {
                    setError("");
                    visit.rename(name);
                  }}
                  onPick={visit.pick}
                  onLeave={() => {
                    if (visit.settle(draft) !== draft) revise(visit.settle);
                  }}
                />
              </form>
            </NewNameHeading>
          )
        }
        close={close}
        dirty={editor.dirty}
        disabled={busy}
      />
      <div className="form" aria-busy={busy}>
        <div className="panel-inputs">
          <VisitLines
            trip={base}
            item={draft}
            details={details}
            option={option?.id}
            openOption={(next) => {
              window.close();
              openOption(next);
            }}
            travelerId={editor.travelerId ?? travelerId}
            window={window}
            disabled={busy}
            save={(item) => {
              revise(() => item);
              window.close();
            }}
            act={(item) => revise(() => item)}
            changeHolds={(holds) =>
              revise((item) => ({
                ...item,
                holds: holds || undefined,
                time: item.time ?? (holds ? "09:00" : null),
              }))
            }
            renderInterest={renderInterest}
            openEntry={edit}
          />
        </div>
        <footer>
          {activity && <EditProblem activity={activity} edits={edits} busy={busy} />}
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
            {editor.saving ? "Saving…" : "Add to " + formatDate(draft.date!, { weekday: "long" })}
          </button>
        </footer>
      </div>
    </section>
  );
}
