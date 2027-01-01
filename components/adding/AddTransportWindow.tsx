"use client";

import { useState } from "react";
import { Ellipsis } from "lucide-react";
import type { VisitEditor } from "../planner/panels/useVisitPanels";
import { inspectLegs, type LegField } from "../transport/inspectLegs";
import { changeDay, type LegDraft, newLeg } from "../transport/transportDraft";
import { windowFor } from "../transport/TransportWindows";
import { findZones } from "../transport/useAirportZones";
import { type TransportWindowName, useLegDraft } from "../transport/useLegDraft";
import { useTyping } from "../ui/windows/DetailLine";
import type { Pasting, StartedTransport } from "./adding";
import { PasteRow } from "./PasteRow";
import { TransportKinds } from "./TransportKinds";
import { TransportRoute } from "./TransportRoute";
import { useAddWindow } from "./useAddWindow";
import { useProblem } from "./useProblem";
import { WindowActions, WindowForm } from "./WindowForm";
import { firstOf, sure } from "@/lib/sure";

const shownIn = (form: HTMLFormElement, field?: LegField) =>
  !!field && !!form.querySelector(`[data-field="${field}"]`);

export function AddTransportWindow({
  editor,
  anchor,
  onClose,
  save,
  openDetails,
  pause,
  pasting,
}: {
  editor: VisitEditor;
  anchor: string;
  onClose: () => void;
  save: (transport: StartedTransport) => void;
  openDetails: (transport: StartedTransport) => void;
  pause: (transport: StartedTransport) => void;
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
  const details = (window?: TransportWindowName, legs = [leg]) => {
    if (check.field === "date") problem.show(check.error, "date");
    else state.finish(() => openDetails({ entered: dirty, legs, window }));
  };
  const dated = () =>
    check.field === "date" ? { ...leg, ...changeDay(leg, sure(editor.initial.date)) } : leg;

  async function submit() {
    const legs = [await findZones(leg)];
    const form = state.form.current;
    if (!form) return;
    const wrong = firstOf(inspectLegs(trip, legs, person));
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
        <TransportKinds draft={fields}>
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
