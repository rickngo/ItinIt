"use client";

import { useState } from "react";
import type { ItemDraft } from "@/lib/model";
import { savedDetails } from "../../library/activityDetails";
import { EditProblem } from "../../library/ActivityFields";
import { NameHeading, NewNameHeading } from "../../library/NameHeading";
import { useOpenWindow } from "../../ui/windows/useOpenWindow";
import { lookOf } from "../../ui/items";
import { SuggestField } from "../../ui/fields/SuggestField";
import { useNewVisit } from "../../visits/useNewVisit";
import { addTo } from "../../visits/visitLabels";
import { VisitLines, type VisitWindowName } from "../../visits/VisitLines";
import type { Planner } from "../usePlanner";
import type { VisitEditor } from "./useVisitPanels";
import { DraftPanel, NameForm, useDraftSave } from "./DraftPanel";
import { sure } from "@/lib/sure";

export function NewVisitPanel({
  view,
  panels,
  openers,
  saving,
  changes,
  library,
  interest,
  editor,
}: Pick<Planner, "view" | "panels" | "openers" | "saving" | "changes" | "library" | "interest"> & {
  editor: VisitEditor;
}) {
  const { colors, travelerId, trip } = view;
  const { edit } = openers;
  const { saveItem } = changes;
  const { edits } = library;
  const { renderInterest } = interest;
  const { initial: draft, base } = editor;
  const quick = !!draft.itineraryOnly;
  const [hasName] = useState(!!draft.activityId || (quick && !!draft.title));
  const revise = (change: (item: ItemDraft) => ItemDraft) => panels.revise(editor, change);
  const [placing, setPlacing] = useState(editor.open === "when");
  const window = useOpenWindow<VisitWindowName>(editor.open, () => setPlacing(false));
  const visit = useNewVisit(trip, draft, revise);
  const settled = visit.settle(draft);
  const form = useDraftSave({ panels, saving }, editor, "visit", window.name);
  const { busy } = form;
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

  const send = (save: typeof form.submit, next = draft) => {
    const item = visit.settle(next);
    const title = item.title.trim();
    void save(
      () => (!title ? "Enter a name." : visit.unclear ? "Choose the saved activity you mean." : ""),
      () =>
        saveItem({ ...item, title, kind: item.time ? "visit" : "idea" }, editor, {
          adjust: () => window.open("when"),
        }),
    );
  };
  const submit = () => send(form.submit);
  return (
    <DraftPanel
      panels={panels}
      editor={editor}
      label={"Add " + (draft.title.trim() || (quick ? "quick item" : "activity"))}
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
              if (activity) edits.change(activity, { title: name }, true);
              if (!option) revise((item) => ({ ...item, title: name.trim() || item.title }));
              else if (name.trim())
                revise((item) => ({
                  ...item,
                  options: sure(item.options).map((o) =>
                    o.id === option.id ? { ...o, title: name.trim() } : o,
                  ),
                }));
            }}
          />
        ) : (
          <NewNameHeading draft={draft} colors={colors}>
            <NameForm submit={submit}>
              <SuggestField
                label="Name"
                input={{
                  placeholder: draft.options ? "Group lunch" : quick ? "Quick item name" : "Activity name",
                  autoFocus: true,
                }}
                value={draft.title}
                options={visit.matches}
                onType={(name) => {
                  form.clearError();
                  visit.rename(name);
                }}
                onPick={visit.pick}
                onLeave={() => {
                  if (settled !== draft) revise(visit.settle);
                }}
              />
            </NameForm>
          </NewNameHeading>
        )
      }
      state={form}
      action={addTo(sure(draft.date))}
      placing={placing}
      submit={submit}
      problem={activity && <EditProblem activity={activity} edits={edits} busy={busy} />}
    >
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
        place={
          placing
            ? (item) => {
                revise(() => item);
                window.close();
                send(form.save, item);
              }
            : undefined
        }
        act={(item) => revise(() => item)}
        changeHolds={(holds) =>
          revise((item) => ({
            ...item,
            holds: holds || undefined,
            time: item.time ?? (holds ? "09:00" : null),
          }))
        }
        renderInterest={renderInterest}
        openItem={edit}
      />
    </DraftPanel>
  );
}
