"use client";

import { useState } from "react";
import { Ellipsis } from "lucide-react";
import type { Route } from "@/lib/model";
import type { VisitEditor } from "../planner/panels/useVisitPanels";
import { inspectLegs, type LegField } from "../transport/inspectLegs";
import { changeDay, type LegDraft, newLeg } from "../transport/journeyDraft";
import { windowFor } from "../transport/JourneyWindows";
import { findZones } from "../transport/useAirportZones";
import { type JourneyWindowName, useLegDraft } from "../transport/useLegDraft";
import { useTyping } from "../ui/windows/DetailLine";
import type { Pasting, StartedJourney } from "./adding";
import { PasteRow } from "./PasteRow";
import { TransportKinds } from "./TransportKinds";
import { TransportRoute } from "./TransportRoute";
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
  pasting,
}: {
  editor: VisitEditor;
  home: Route;
  anchor: string;
  onClose: () => void;
  save: (journey: StartedJourney) => void;
  openDetails: (journey: StartedJourney) => void;
  pause: (journey: StartedJourney) => void;
  pasting: Pasting;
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
  const leave = () => dirty && pause({ entered: true, legs: [dated()] });
  if (pasting.shown) return pasting.show(leave);
  return (
    <WindowForm
      state={state}
      anchor={anchor}
      label="Add transport"
      error={problem.error}
      errorId={problem.errorId}
      other={<PasteRow start={pasting.start} />}
      leave={leave}
      submit={() => void submit()}
    >
      <div className="form add-fields add-transport">
        <TransportRoute draft={fields} />
        <TransportKinds draft={fields} home={home}>
          <button type="button" onClick={() => details("kind")}>
            <Ellipsis size={16} aria-hidden="true" />
            Other
          </button>
        </TransportKinds>
        <WindowActions words="Add transport" openDetails={() => details()} />
      </div>
    </WindowForm>
  );
}
