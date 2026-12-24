"use client";

import { useState } from "react";
import { MoonStar } from "lucide-react";
import { stayWord } from "@/lib/accommodation";
import { formatDate, type Trip } from "@/lib/model";
import { changeNight, chooseHotel, saveStay } from "@/lib/planning";
import { savedDetails } from "../library/activityDetails";
import { EditProblem } from "../library/ActivityFields";
import { NameHeading, NewStayHeading } from "../library/NameHeading";
import { PanelHeader } from "../library/PanelHeader";
import { NightWindow } from "../stays/NightWindow";
import { StayComparison } from "../stays/StayComparison";
import { StayLines } from "../stays/StayLines";
import type { StayWindowName } from "../stays/stayPlan";
import { useNewStay } from "../stays/useNewStay";
import { DetailAction, useOpenWindow } from "../ui/DetailLine";
import { message } from "../ui/message";
import { SuggestField } from "../ui/SuggestField";
import { focusNewName } from "./pageFocus";
import type { Planner } from "./usePlanner";
import type { VisitEditor } from "./useVisitPanels";

/** A new stay, or a night without one. The same lines as later, kept as a draft until it is added. */
export function NewStayPanel({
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
  const { colors, commitEdit, comparison, disabled, edits, jump, labels, panelFocus, panels } = planner;
  const { sentForm, setResult, travelerId } = planner;
  const { base, initial } = editor;
  const day = initial.date!;
  const [fromSaved] = useState(!!initial.activityId);
  const [hotel, openHotel] = useState<string>();
  const [error, setError] = useState("");
  const draft = useNewStay(editor, () => {
    setError("");
    panels.update(editor, {});
  });
  const window = useOpenWindow<StayWindowName>();
  const { plan, several, night } = draft;
  const shown =
    several && hotel && plan.stay.options!.some((o) => o.activityId === hotel) ? hotel : undefined;
  const about = several ? shown : plan.stay.activityId;
  const activity = about ? edits.find(about) : undefined;
  const detailsOf = (id: string) => draft.newDetails(id) ?? savedDetails(base, edits.find(id)!, edits);
  const details = about ? detailsOf(about) : undefined;
  const busy = disabled || !!editor.saving;

  async function send(next: Trip, from: string) {
    try {
      const saved = await commitEdit(next, base, {
        editor,
        shown: () => jump(from),
        theirs: () => panels.discard(editor),
      });
      if (!saved) return;
      sentForm(editor);
      setResult("Stay saved · " + formatDate(from));
    } catch (e) {
      panels.update(editor, { failed: true });
      throw e;
    }
  }
  async function submit() {
    // A window that is still open has something to correct.
    if (busy || window.name) return;
    const wrong = draft.unclear
      ? "Choose the saved hotel you mean."
      : several || draft.name?.trim()
        ? ""
        : "Enter a name.";
    setError(wrong);
    if (wrong) return focusNewName();
    try {
      const { stay, added } = draft.settled();
      await send(saveStay(base, stay, added), stay.checkIn);
    } catch (e) {
      setError(message(e, "Couldn’t save this stay. Try again."));
      panelFocus.focusNext("retry");
    }
  }
  const person = base.travelers.find((t) => t.id === travelerId);
  const everyone = !!night.override && !night.override.travelerId;
  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-label={"Add " + ((!several && draft.name?.trim()) || "stay")}
      hidden={editor !== panels.active}
      className="activity-panel visit-panel"
    >
      <PanelHeader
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
            <NewStayHeading colors={colors}>
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  void submit();
                }}
              >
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
                  onPick={draft.pick}
                  onLeave={draft.settle}
                />
              </form>
            </NewStayHeading>
          )
        }
        close={close}
        dirty={editor.dirty}
        disabled={busy}
      />
      <div className="form" aria-busy={busy}>
        <div className="panel-inputs">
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
                    save={(status, reason) =>
                      send(
                        changeNight(
                          base,
                          day,
                          everyone ? undefined : person?.id,
                          status || undefined,
                          reason,
                        ),
                        day,
                      )
                    }
                  />
                )}
              </DetailAction>
            )}
          </StayLines>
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
            {editor.saving ? "Saving…" : "Add stay"}
          </button>
        </footer>
      </div>
      {several && comparison && editor === panels.active && (
        <StayComparison
          plan={plan}
          place={comparison}
          active={shown}
          disabled={busy}
          detailsOf={detailsOf}
          open={openHotel}
          choose={(id) => draft.save({ ...plan, stay: chooseHotel(plan.stay, id) })}
        />
      )}
    </section>
  );
}
