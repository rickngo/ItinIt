"use client";

import { useState } from "react";
import { formatDate, type ItemDraft } from "@/lib/model";
import { savedDetails } from "../../library/activityDetails";
import { EditProblem } from "../../library/ActivityFields";
import { NameHeading, NewNameHeading } from "../../library/NameHeading";
import { useOpenWindow } from "../../ui/windows/DetailLine";
import { lookOf } from "../../ui/items";
import { SuggestField } from "../../ui/fields/SuggestField";
import { useNewVisit } from "../../visits/useNewVisit";
import { VisitLines, type VisitWindowName } from "../../visits/VisitLines";
import { DraftPanel, type DraftPanelProps, NameForm, useDraftSave } from "./DraftPanel";

export function NewVisitPanel(props: DraftPanelProps) {
  const { planner, editor } = props;
  const { colors, edit, edits, panels, renderInterest, saveItem, travelerId, trip } = planner;
  const { initial: draft, base } = editor;
  const quick = !!draft.itineraryOnly;
  const [hasName] = useState(!!draft.activityId || (quick && !!draft.title));
  const revise = (change: (item: ItemDraft) => ItemDraft) => panels.revise(editor, change);
  const window = useOpenWindow<VisitWindowName>(editor.open);
  const form = useDraftSave(planner, editor, "visit", window.name);
  const { busy } = form;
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

  const submit = () => {
    const item = visit.settle(draft);
    const title = item.title.trim();
    void form.submit(
      () => (!title ? "Enter a name." : visit.unclear ? "Choose the saved activity you mean." : ""),
      () =>
        saveItem({ ...item, title, kind: item.time ? "visit" : "idea" }, editor, () => window.open("when")),
    );
  };
  return (
    <DraftPanel
      {...props}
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
              if (activity) edits.change(activity, "title", name, true);
              if (!option) revise((item) => ({ ...item, title: name.trim() || item.title }));
              else if (name.trim())
                revise((item) => ({
                  ...item,
                  options: item.options!.map((o) => (o.id === option.id ? { ...o, title: name.trim() } : o)),
                }));
            }}
          />
        ) : (
          <NewNameHeading quick={quick}>
            <NameForm submit={submit}>
              <SuggestField
                label="Name"
                placeholder={draft.options ? "Group lunch" : quick ? "Quick item name" : "Activity name"}
                value={draft.title}
                options={visit.matches}
                autoFocus
                onType={(name) => {
                  form.clearError();
                  visit.rename(name);
                }}
                onPick={visit.pick}
                onLeave={() => {
                  if (visit.settle(draft) !== draft) revise(visit.settle);
                }}
              />
            </NameForm>
          </NewNameHeading>
        )
      }
      state={form}
      action={"Add to " + formatDate(draft.date!, { weekday: "long" })}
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
    </DraftPanel>
  );
}
