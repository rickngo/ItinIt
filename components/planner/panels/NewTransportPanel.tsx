"use client";

import { useRef, useState } from "react";
import { formatDate } from "@/lib/model";
import { NameHeading } from "../../library/NameHeading";
import { inspectLegs, type LegCheck } from "../../transport/inspectLegs";
import { SeveralLegs } from "../../transport/SeveralLegs";
import { TransportLines } from "../../transport/TransportLines";
import { transportName, newLeg, routeName } from "../../transport/transportDraft";
import { windowFor } from "../../transport/TransportWindows";
import type { TransportWindowName, TransportWindowProps } from "../../transport/useLegDraft";
import { useLegs } from "../../transport/useLegs";
import { useOpenLegs } from "../../transport/useOpenLegs";
import { useProblem } from "../../ui/fields/useProblem";
import { useOpenWindow } from "../../ui/windows/useOpenWindow";
import type { Planner } from "../usePlanner";
import type { VisitEditor } from "./useVisitPanels";
import { DraftPanel, useDraftSave, useFirstField } from "./DraftPanel";
import { firstOf } from "@/lib/sure";

export function NewTransportPanel({
  view,
  panels,
  saving,
  changes,
  editor,
}: Pick<Planner, "view" | "panels" | "saving" | "changes"> & { editor: VisitEditor }) {
  const { colors } = view;
  const { keepMode, saveNewTransport } = changes;
  const { base, travelerId: person, transport: started } = editor;
  const [first] = useState(() => started?.legs ?? [newLeg(editor)]);
  const [found] = useState(
    () => started?.open && inspectLegs(base, first, person).find((check) => check.error),
  );
  const many = first.length > 1;
  const [wrong, setWrong] = useState<LegCheck | undefined>(many ? undefined : found);
  const window = useOpenWindow<TransportWindowName>(many ? undefined : started?.open, () =>
    setWrong(undefined),
  );
  const form = useDraftSave({ panels, saving }, editor, "transport", window.name);
  const { busy } = form;
  const list = useRef<HTMLOListElement>(null);
  const problem = useProblem(
    list,
    many && found ? { error: found.error, field: found.field, part: found.plan.id } : undefined,
  );
  const saveMode: TransportWindowProps["saveMode"] = async (mode, remove, trip) => {
    const next = await keepMode(mode, remove, trip);
    panels.update(editor, { base: next });
    return next;
  };
  const draft = useLegs({
    source: { trip: base, legs: first },
    person,
    keepMode: saveMode,
    changed: () => {
      form.clearError();
      problem.clear();
      panels.touch(editor);
    },
  });
  const opened = started?.legId ?? found?.plan.id;
  const openLegs = useOpenLegs({ draft, list, first: opened ? [opened] : [] });
  const { legs } = draft;
  const only = firstOf(legs);
  const several = legs.length > 1;
  const name = several ? transportName(legs) : routeName(only) || "New transport";
  useFirstField();

  function showWrong(check: LegCheck) {
    const { error, field, plan } = check;
    if (several) {
      openLegs.show(plan.id);
      return problem.show(error, field, plan.id);
    }
    setWrong(check);
    window.open(windowFor(field));
  }
  const submit = () =>
    void form.submit(
      () => "",
      async () => {
        const invalid = inspectLegs(base, legs, person).find((c) => c.error);
        if (invalid) return showWrong(invalid);
        await saveNewTransport(editor, legs, (legId) => {
          if (several) openLegs.show(legId);
          else window.open("when");
        });
      },
    );
  const shared = {
    person,
    placed: false,
    window,
    disabled: busy,
    saveMode,
    save: (...next: Parameters<TransportWindowProps["save"]>) => {
      draft.set(...next);
      window.close();
    },
  };
  return (
    <DraftPanel
      panels={panels}
      editor={editor}
      label="Add transport"
      title={
        <NameHeading
          name={name}
          kind="transport"
          subcategory={only.mode.type}
          colors={colors}
          disabled={busy}
        />
      }
      state={form}
      action={"Add to " + formatDate(only.start.date, { weekday: "long" })}
      submit={submit}
    >
      {several ? (
        <SeveralLegs
          saved={base}
          draft={draft}
          openLegs={openLegs}
          problem={problem}
          list={list}
          window={window}
          form={shared}
          disabled={busy}
          removeLeg={draft.remove}
        />
      ) : (
        <TransportLines
          {...shared}
          trip={base}
          leg={only}
          wrong={wrong}
          addConnection={() => openLegs.add(only.id)}
          addBefore={() => openLegs.add()}
        />
      )}
    </DraftPanel>
  );
}
