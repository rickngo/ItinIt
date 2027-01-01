"use client";

import { useState } from "react";
import { formatDate } from "@/lib/model";
import { NameHeading } from "../../library/NameHeading";
import { inspectLegs, type LegCheck } from "../../transport/inspectLegs";
import { TransportLines } from "../../transport/TransportLines";
import { transportName, type LegDraft, newLeg, routeName } from "../../transport/transportDraft";
import { windowFor } from "../../transport/TransportWindows";
import type { TransportWindowName } from "../../transport/useLegDraft";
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
  const { base, travelerId: person } = editor;
  const [legs, setLegs] = useState(() => editor.transport?.legs ?? [newLeg(editor)]);
  const [legId, openLeg] = useState(editor.transport?.legId);
  const [wrong, setWrong] = useState<LegCheck | undefined>(
    () => editor.transport?.open && inspectLegs(base, legs, person).find((c) => c.error),
  );
  const window = useOpenWindow<TransportWindowName>(editor.transport?.open, () => setWrong(undefined));
  const form = useDraftSave({ panels, saving }, editor, "transport", window.name);
  const { busy } = form;
  const one = legs.length > 1 ? legs.find((l) => l.id === legId) : firstOf(legs);
  const name = one ? routeName(one) || "New transport" : transportName(legs);
  useFirstField();

  function change(next: LegDraft[]) {
    setLegs(next);
    form.clearError();
    panels.touch(editor);
  }
  const submit = () =>
    void form.submit(
      () => "",
      async () => {
        const invalid = inspectLegs(base, legs, person).find((c) => c.error);
        if (invalid) {
          openLeg(invalid.plan.id);
          setWrong(invalid);
          return window.open(windowFor(invalid.field));
        }
        await saveNewTransport(editor, legs, (legId) => {
          openLeg(legId);
          window.open("when");
        });
      },
    );
  return (
    <DraftPanel
      panels={panels}
      editor={editor}
      label="Add transport"
      title={
        <NameHeading
          name={name}
          kind="transport"
          subcategory={(one ?? firstOf(legs)).mode.type}
          colors={colors}
          disabled={busy}
        />
      }
      state={form}
      action={"Add to " + formatDate(firstOf(legs).start.date, { weekday: "long" })}
      submit={submit}
    >
      <TransportLines
        trip={base}
        legs={legs}
        legId={one?.id}
        person={person}
        placed={false}
        window={window}
        wrong={wrong}
        disabled={busy}
        save={(next) => {
          const added = next.find((l) => !legs.some((old) => old.id === l.id));
          change(next);
          window.close();
          if (added) openLeg(added.id);
        }}
        saveMode={async (mode, remove, trip) => {
          const next = await keepMode(mode, remove, trip);
          panels.update(editor, { base: next });
          return next;
        }}
        openLeg={(next) => {
          window.close();
          openLeg(next);
        }}
        removeLeg={(id) => {
          openLeg(undefined);
          change(legs.filter((l) => l.id !== id));
        }}
      />
    </DraftPanel>
  );
}
