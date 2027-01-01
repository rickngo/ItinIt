"use client";

import { type ActivityId, leadPlaceToStay, travelerNames } from "@/lib/model";
import { useState } from "react";
import { MoonStar } from "lucide-react";
import { changeNights, choosePlaceToStay } from "@/lib/planning";
import { savedDetails } from "../../library/activityDetails";
import { EditProblem } from "../../library/ActivityFields";
import { NameHeading, NewStayHeading } from "../../library/NameHeading";
import { type NightStatus, NightWindow } from "../../stays/NightWindow";
import { StayComparison } from "../../stays/StayComparison";
import { StayLines } from "../../stays/StayLines";
import type { StayWindowName } from "../../stays/stayPlan";
import { useNewStay } from "../../stays/useNewStay";
import { DetailAction } from "../../ui/windows/DetailAction";
import { useOpenWindow } from "../../ui/windows/useOpenWindow";
import { SuggestField } from "../../ui/fields/SuggestField";
import type { Planner } from "../usePlanner";
import type { VisitEditor } from "./useVisitPanels";
import { DraftPanel, NameForm, useDraftSave } from "./DraftPanel";
import { sure } from "@/lib/sure";

export function NewStayPanel({
  view,
  panels,
  saving,
  changes,
  library,
  editor,
}: Pick<Planner, "view" | "panels" | "saving" | "changes" | "library"> & { editor: VisitEditor }) {
  const { colors, labels } = view;
  const { comparison } = panels;
  const { saveNewStay, saveNights } = changes;
  const { edits } = library;
  const { base, initial } = editor;
  const day = sure(initial.date);
  const [fromSaved] = useState(!!initial.activityId);
  const [placeToStay, openPlaceToStay] = useState<ActivityId>();
  const window = useOpenWindow<StayWindowName>(editor.stay?.open);
  const form = useDraftSave({ panels, saving }, editor, "stay", window.name);
  const draft = useNewStay(editor, () => {
    form.clearError();
    panels.touch(editor);
  });
  const { plan, several, night } = draft;
  const shown =
    several && placeToStay && plan.stay.options.some((o) => o.activityId === placeToStay)
      ? placeToStay
      : undefined;
  const about = several ? shown : leadPlaceToStay(plan.stay);
  const activity = about ? edits.find(about) : undefined;
  const detailsOf = (id: ActivityId) =>
    draft.newDetails(id) ?? savedDetails(base, sure(edits.find(id)), edits);
  const details = about ? detailsOf(about) : undefined;

  const { busy } = form;
  const submit = () =>
    void form.submit(
      () => {
        if (draft.unclear) return "Choose which saved place to stay you mean.";
        return several || draft.name?.trim() ? "" : "Enter a name.";
      },
      () => saveNewStay(editor, draft.settled()),
    );
  const everyone = !!night.override && !night.override.travelerId;
  async function saveNight(status: NightStatus, reason: string) {
    const next = changeNights(base, day, everyone ? [] : draft.people, status || undefined, reason);
    try {
      await saveNights(editor, next, day);
    } catch (e) {
      panels.update(editor, { failed: true });
      throw e;
    }
  }
  return (
    <DraftPanel
      panels={panels}
      editor={editor}
      label={"Add " + ((!several && draft.name?.trim()) || "stay")}
      title={
        several || fromSaved ? (
          <NameHeading
            key={about}
            name={details ? details.values.title.trim() || details.activity.name : "Choosing a place to stay"}
            kind="stay"
            subcategory={details?.values.subcategory}
            colors={colors}
            disabled={busy}
            rename={details && ((title) => details.change({ title }))}
          />
        ) : (
          <NewStayHeading subcategory={details?.values.subcategory} colors={colors}>
            <NameForm submit={submit}>
              <SuggestField
                label="Name"
                input={{ placeholder: "Place to stay", autoFocus: true }}
                value={draft.name ?? ""}
                options={draft.matches.map((each) => ({
                  id: each.id,
                  text: [each.name, draft.unclear && (each.address || each.subRegion)]
                    .filter(Boolean)
                    .join(" · "),
                }))}
                onType={draft.rename}
                onPick={draft.pick}
                onLeave={draft.settle}
              />
            </NameForm>
          </NewStayHeading>
        )
      }
      state={form}
      action="Add stay"
      submit={submit}
      problem={activity && <EditProblem activity={activity} edits={edits} busy={busy} />}
      beside={
        several &&
        comparison &&
        editor === panels.active && (
          <StayComparison
            plan={plan}
            place={comparison}
            active={shown}
            disabled={busy}
            detailsOf={detailsOf}
            open={openPlaceToStay}
            choose={(id) => draft.save({ ...plan, stay: choosePlaceToStay(plan.stay, id) })}
          />
        )
      }
    >
      <StayLines
        trip={base}
        plan={plan}
        placeToStay={shown}
        placed={false}
        detailsOf={detailsOf}
        placesToStay={draft.placesToStay}
        window={window}
        disabled={busy}
        save={(next) => {
          draft.save(next);
          window.close();
        }}
        act={draft.save}
        openPlaceToStay={(next) => {
          window.close();
          openPlaceToStay(next);
        }}
      >
        {!several && (
          <DetailAction
            icon={MoonStar}
            words={
              night.status === "No stay yet" && !night.override
                ? "No stay needed this night"
                : night.status + " · Change"
            }
            disabled={busy}
            expanded={window.name === "night"}
            onClick={() => window.open("night")}
          >
            {window.name === "night" && (
              <NightWindow
                day={day}
                info={night}
                whose={everyone ? "Everyone" : travelerNames(base, draft.people, undefined, labels)}
                close={window.close}
                save={saveNight}
              />
            )}
          </DetailAction>
        )}
      </StayLines>
    </DraftPanel>
  );
}
