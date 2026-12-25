"use client";

import { useState } from "react";
import { MoonStar } from "lucide-react";
import { stayWord } from "@/lib/accommodation";
import { formatDate, type Trip } from "@/lib/model";
import { changeNight, chooseHotel, saveStay } from "@/lib/planning";
import { typeMissing } from "../../ui/items";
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
import { DraftPanel, type DraftPanelProps, NameForm, requireType, useDraftSave } from "./DraftPanel";
import { useTypesAfterName } from "./useTypesAfterName";

export function NewStayPanel(props: DraftPanelProps) {
  const { planner, editor } = props;
  const { colors, commitEdit, comparison, edits, jump, labels, panels } = planner;
  const { setResult, travelerId } = planner;
  const { base, initial } = editor;
  const day = initial.date!;
  const [fromSaved] = useState(!!initial.activityId);
  const [hotel, openHotel] = useState<string>();
  const window = useOpenWindow<StayWindowName>(
    initial.activityId || editor.stayCandidates || !initial.title.trim() ? undefined : "type",
  );
  const types = useTypesAfterName(window);
  const saving = useDraftSave(planner, editor, "stay", window.name === "type" ? undefined : window.name);
  const draft = useNewStay(editor, () => {
    saving.clearError();
    panels.touch(editor);
  });
  const { plan, several, night } = draft;
  const shown =
    several && hotel && plan.stay.options!.some((o) => o.activityId === hotel) ? hotel : undefined;
  const about = several ? shown : plan.stay.activityId;
  const activity = about ? edits.find(about) : undefined;
  const detailsOf = (id: string) => draft.newDetails(id) ?? savedDetails(base, edits.find(id)!, edits);
  const details = about ? detailsOf(about) : undefined;

  const newName = !several && !draft.unclear && !!draft.settled().added[0]?.title.trim();
  const untyped = draft.settled().added.find(typeMissing);
  const form = requireType(
    saving,
    untyped
      ? () => {
          if (several) openHotel(untyped.id);
          window.open("type");
        }
      : undefined,
  );
  const { busy } = saving;

  async function send(next: Trip, from: string) {
    const saved = await commitEdit(next, base, {
      editor,
      afterShown: () => jump(from),
      theirs: () => panels.discard(editor),
    });
    if (!saved) return;
    panels.sent(editor);
    setResult("Stay saved · " + formatDate(from));
  }
  const submit = () =>
    void form.submit(
      () => {
        if (draft.unclear) return "Choose the saved hotel you mean.";
        return several || draft.name?.trim() ? "" : "Enter a name.";
      },
      async () => {
        const { stay, added } = draft.settled();
        await send(saveStay(base, stay, added), stay.checkIn);
      },
    );
  const person = base.travelers.find((t) => t.id === travelerId);
  const everyone = !!night.override && !night.override.travelerId;
  async function saveNight(status: NightStatus, reason: string) {
    try {
      await send(changeNight(base, day, everyone ? undefined : person?.id, status || undefined, reason), day);
    } catch (e) {
      panels.update(editor, { failed: true });
      throw e;
    }
  }
  return (
    <DraftPanel
      {...props}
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
            <NameForm submit={() => types.entered(newName, submit)}>
              <SuggestField
                label="Name"
                placeholder="Hotel or place to stay"
                value={draft.name ?? ""}
                options={draft.matches.map((each) => ({
                  id: each.id,
                  text: [each.name, draft.unclear && (each.address || each.subRegion)]
                    .filter(Boolean)
                    .join(" · "),
                }))}
                autoFocus
                onType={draft.rename}
                onPick={(id) => {
                  draft.pick(id);
                  if (window.name === "type") window.close();
                }}
                onLeave={() => {
                  draft.settle();
                  types.left(newName);
                }}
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
