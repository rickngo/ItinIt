"use client";

import { useState } from "react";
import { Ellipsis } from "lucide-react";
import type { Route } from "@/lib/model";
import { TypeChip } from "../library/TypePicker";
import type { VisitEditor } from "../planner/panels/useVisitPanels";
import { changeMode } from "../transport/changeMode";
import { inspectLegs, type LegField } from "../transport/inspectLegs";
import { changeDay, type LegDraft, modeChoices, modeKey, newLeg } from "../transport/journeyDraft";
import { windowFor } from "../transport/JourneyWindows";
import { ArrivalDay, DepartureDay, LegClocks, needsArrivalDay, RouteFields } from "../transport/LegFields";
import { findZones } from "../transport/useAirportZones";
import { type JourneyWindowName, useLegDraft } from "../transport/useLegDraft";
import { useTyping } from "../ui/windows/DetailLine";
import type { StartedJourney } from "./adding";
import { useAddWindow } from "./useAddWindow";
import { useProblem } from "./useProblem";
import { WindowActions, WindowForm } from "./WindowForm";

const shownIn = (form: HTMLFormElement, field?: LegField) =>
  !!field && !!form.querySelector(`[data-field="${field}"]`);

export function AddTransportWindow({
  editor,
  home,
  anchor,
  onClose,
  save,
  openDetails,
  pause,
}: {
  editor: VisitEditor;
  home: Route;
  anchor: string;
  onClose: () => void;
  save: (journey: StartedJourney) => void;
  openDetails: (journey: StartedJourney) => void;
  pause: (journey: StartedJourney) => void;
}) {
  const { base: trip, travelerId: person } = editor;
  const state = useAddWindow(onClose);
  const problem = useProblem(state.form);
  const [first] = useState(() => newLeg(editor));
  const draft = useLegDraft(
    {
      trip,
      legs: [first],
      person,
      placed: false,
      save: () => {},
      saveMode: () => Promise.resolve(trip),
      close: onClose,
    },
    first.id,
  );
  const { leg, check, dirty } = draft;
  const [choices] = useState(() => modeChoices(trip));
  useTyping(dirty);
  const change = (update: (leg: LegDraft) => LegDraft) => {
    problem.clear();
    draft.change(update);
  };
  const fields = { ...draft, change };
  const details = (window?: JourneyWindowName, legs = [leg]) => {
    if (check.field === "date") problem.show(check.error, "date");
    else state.finish(() => openDetails({ entered: dirty, legs, window }));
  };
  const dated = () => (check.field === "date" ? { ...leg, ...changeDay(leg, editor.initial.date!) } : leg);

  async function submit() {
    const legs = [await findZones(leg)];
    const form = state.form.current;
    if (!form) return;
    const wrong = inspectLegs(trip, legs, person)[0]!;
    if (!wrong.error) return state.finish(() => save({ entered: true, legs }));
    if (shownIn(form, wrong.field)) return problem.show(wrong.error, wrong.field);
    details(windowFor(wrong.field), legs);
  }
  return (
    <WindowForm
      state={state}
      anchor={anchor}
      label="Add transport"
      error={problem.error}
      errorId={problem.errorId}
      leave={() => dirty && pause({ entered: true, legs: [dated()] })}
      submit={() => void submit()}
    >
      <div className="form add-fields add-transport">
        <div className="fields">
          <RouteFields draft={fields} />
        </div>
        <div className="fields add-when">
          <DepartureDay draft={fields} />
          <LegClocks draft={fields} />
          {needsArrivalDay(leg) && <ArrivalDay draft={fields} />}
        </div>
        <div className="type-picker">
          <div className="type-group" role="group" aria-label="Kind of transport">
            {[...choices.presets, ...choices.custom].map((mode) => (
              <TypeChip
                key={modeKey(mode)}
                category="transport"
                subcategory={mode.type}
                pressed={modeKey(mode) === modeKey(leg.mode)}
                pick={() => change((now) => changeMode(now, mode, { trip, time: check.time, home }))}
              >
                {mode.name}
              </TypeChip>
            ))}
            <button type="button" onClick={() => details("kind")}>
              <Ellipsis size={16} aria-hidden="true" />
              Other
            </button>
          </div>
        </div>
        <WindowActions words="Add transport" openDetails={() => details()} />
      </div>
    </WindowForm>
  );
}
