"use client";

import { leadHotel } from "@/lib/model";
import { useState } from "react";
import { MoonStar } from "lucide-react";
import { stayWord } from "@/lib/accommodation";
import { changeNight, chooseHotel } from "@/lib/planning";
import { savedDetails } from "../../library/activityDetails";
import { EditProblem } from "../../library/ActivityFields";
import { NameHeading, NewStayHeading } from "../../library/NameHeading";
import { type NightStatus, NightWindow } from "../../stays/NightWindow";
import { StayComparison } from "../../stays/StayComparison";
import { StayLines } from "../../stays/StayLines";
import type { StayWindowName } from "../../stays/stayPlan";
import { useNewStay } from "../../stays/useNewStay";
import { DetailAction, useOpenWindow } from "../../ui/windows/DetailLine";
import { SuggestField } from "../../ui/fields/SuggestField";
import type { Planner } from "../usePlanner";
import type { VisitEditor } from "./useVisitPanels";
import { DraftPanel, NameForm, useDraftSave } from "./DraftPanel";

export function NewStayPanel({
  view,
  panels,
  saves,
  changes,
  library,
  editor,
}: Pick<Planner, "view" | "panels" | "saves" | "changes" | "library"> & { editor: VisitEditor }) {
  const { colors, labels, travelerId } = view;
  const { comparison } = panels;
  const { saveNewStay, saveNights } = changes;
  const { edits } = library;
  const { base, initial } = editor;
  const day = initial.date!;
  const [fromSaved] = useState(!!initial.activityId);
  const [hotel, openHotel] = useState<string>();
  const window = useOpenWindow<StayWindowName>(editor.stay?.open);
  const form = useDraftSave({ panels, saves }, editor, "stay", window.name);
  const draft = useNewStay(editor, () => {
    form.clearError();
    panels.touch(editor);
  });
  const { plan, several, night } = draft;
  const shown = several && hotel && plan.stay.options.some((o) => o.activityId === hotel) ? hotel : undefined;
  const about = several ? shown : leadHotel(plan.stay);
  const activity = about ? edits.find(about) : undefined;
  const detailsOf = (id: string) => draft.newDetails(id) ?? savedDetails(base, edits.find(id)!, edits);
  const details = about ? detailsOf(about) : undefined;

  const { busy } = form;
  const submit = () =>
    void form.submit(
      () => {
        if (draft.unclear) return "Choose the saved hotel you mean.";
        return several || draft.name?.trim() ? "" : "Enter a name.";
      },
      () => saveNewStay(editor, draft.settled()),
    );
  const person = base.travelers.find((t) => t.id === travelerId);
  const everyone = !!night.override && !night.override.travelerId;
  async function saveNight(status: NightStatus, reason: string) {
    const whose = everyone ? undefined : person?.id;
    const next = changeNight(base, day, whose, status || undefined, reason);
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
            name={details ? details.values.title.trim() || details.activity.name : "Choosing a hotel"}
            kind="hotel"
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
                input={{ placeholder: "Hotel or place to stay", autoFocus: true }}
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
            open={openHotel}
            choose={(id) => draft.save({ ...plan, stay: chooseHotel(plan.stay, id) })}
          />
        )
      }
    >
      <StayLines
        trip={base}
        plan={plan}
        hotel={shown}
        placed={false}
        detailsOf={detailsOf}
        hotels={draft.hotels}
        window={window}
        disabled={busy}
        save={(next) => {
          draft.save(next);
          window.close();
        }}
        act={draft.save}
        openHotel={(next) => {
          window.close();
          openHotel(next);
        }}
      >
        {!several && (
          <DetailAction
            icon={MoonStar}
            words={
              night.status === "Needs accommodation" && !night.override
                ? "No stay needed this night"
                : stayWord(night.status) + " · Change"
            }
            disabled={busy}
            expanded={window.name === "night"}
            onClick={() => window.open("night")}
          >
            {window.name === "night" && (
              <NightWindow
                day={day}
                info={night}
                whose={everyone ? "Everyone" : person && (labels.get(person.id) ?? person.name)}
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
