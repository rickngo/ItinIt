"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Ellipsis, Plus } from "lucide-react";
import type { LegId } from "@/lib/model";
import type { VisitEditor } from "../planner/panels/useVisitPanels";
import { inspectLegs } from "../transport/inspectLegs";
import { LegCards } from "../transport/LegCards";
import { RemoveLeg } from "../transport/RemoveLeg";
import { changeDay, newLeg } from "../transport/transportDraft";
import { TransportRoute } from "../transport/TransportRoute";
import { windowFor } from "../transport/TransportWindows";
import { findZones } from "../transport/useAirportZones";
import { useLegs } from "../transport/useLegs";
import { useOpenLegs } from "../transport/useOpenLegs";
import { useTyping } from "../ui/windows/typing";
import type { Pasting, StartedTransport } from "./adding";
import { PasteRow } from "./PasteRow";
import { TransportKinds } from "./TransportKinds";
import { useAddWindow } from "./useAddWindow";
import { markedField } from "../ui/fields/markField";
import { useProblem } from "../ui/fields/useProblem";
import { WindowActions, WindowForm } from "./WindowForm";
import { firstOf, lastOf, sure } from "@/lib/sure";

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
  const list = useRef<HTMLOListElement>(null);
  const draft = useLegs({
    source: { trip, legs: [first] },
    person,
    keepMode: () => Promise.resolve(trip),
    changed: problem.clear,
  });
  const openLegs = useOpenLegs({ draft, list, first: [first.id], alone: true });
  const { legs, checks, typed } = draft;
  const several = legs.length > 1;
  const entered = typed || several;
  useTyping(entered);

  function showWrong({ error, field, plan }: (typeof checks)[number]) {
    flushSync(() => openLegs.show(plan.id));
    problem.show(error, field, several ? plan.id : undefined);
  }
  function details(more: Omit<StartedTransport, "entered" | "legs"> = {}, known = legs) {
    const undated = checks.find((check) => check.field === "date");
    if (undated) showWrong(undated);
    else state.finish(() => openDetails({ entered, legs: known, ...more }));
  }
  const dated = () =>
    legs.map((leg, i) =>
      sure(checks[i]).field === "date" ? { ...leg, ...changeDay(leg, sure(editor.initial.date)) } : leg,
    );

  async function submit() {
    const known = await Promise.all(legs.map(findZones));
    const form = state.form.current;
    if (!form) return;
    const wrong = inspectLegs(trip, known, person).find((check) => check.error);
    if (!wrong) return state.finish(() => save({ entered: true, legs: known }));
    showWrong(wrong);
    if (!markedField(form, problem.errorId))
      details({ legId: wrong.plan.id, window: windowFor(wrong.field) }, known);
  }
  const leave = () => entered && pause({ entered: true, legs: dated() });
  if (pasting.shown) return pasting.show(leave);
  const fieldsOf = (id: LegId) => {
    const fields = draft.editing(id);
    return (
      <>
        <TransportRoute draft={fields} />
        <TransportKinds draft={fields}>
          <button type="button" onClick={() => details({ legId: id, window: "kind" })}>
            <Ellipsis size={16} aria-hidden="true" />
            Other
          </button>
        </TransportKinds>
        {several && (
          <div className="leg-actions">
            <RemoveLeg remove={() => draft.remove(id)} />
          </div>
        )}
      </>
    );
  };
  return (
    <WindowForm
      state={state}
      anchor={anchor}
      label="Add transport"
      error={problem.part ? "" : problem.error}
      errorId={problem.errorId}
      other={<PasteRow start={pasting.start} />}
      leave={leave}
      submit={() => void submit()}
    >
      <div className="form add-fields add-transport">
        {several ? (
          <LegCards legs={legs} checks={checks} openLegs={openLegs} problem={problem} list={list}>
            {fieldsOf}
          </LegCards>
        ) : (
          fieldsOf(firstOf(legs).id)
        )}
        <button
          type="button"
          className="detail-action add-connection"
          onClick={() => openLegs.add(lastOf(legs).id)}
        >
          <Plus size={18} aria-hidden="true" />
          Add connection
        </button>
        <WindowActions words="Add transport" openDetails={() => details()} />
      </div>
    </WindowForm>
  );
}
