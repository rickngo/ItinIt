"use client";

import { useState } from "react";
import { formatDate } from "@/lib/model";
import { NameHeading } from "../../library/NameHeading";
import { inspectLegs, type LegCheck } from "../../transport/inspectLegs";
import { JourneyLines } from "../../transport/JourneyLines";
import { journeyName, type LegDraft, newLeg, routeName } from "../../transport/journeyDraft";
import { windowFor } from "../../transport/JourneyWindows";
import type { JourneyWindowName } from "../../transport/useLegDraft";
import { useOpenWindow } from "../../ui/windows/DetailLine";
import type { Planner } from "../usePlanner";
import type { VisitEditor } from "./useVisitPanels";
import { DraftPanel, useDraftSave, useFirstField } from "./DraftPanel";

export function NewJourneyPanel({
  view,
  panels,
  saves,
  changes,
  editor,
}: Pick<Planner, "view" | "panels" | "saves" | "changes"> & { editor: VisitEditor }) {
  const { colors } = view;
  const { keepMode, saveNewJourney } = changes;
  const { base, travelerId: person } = editor;
  const [legs, setLegs] = useState(() => editor.journey?.legs ?? [newLeg(editor)]);
  const [part, openPart] = useState(editor.journey?.part);
  const [wrong, setWrong] = useState<LegCheck | undefined>(
    () => editor.journey?.open && inspectLegs(base, legs, person).find((c) => c.error),
  );
  const window = useOpenWindow<JourneyWindowName>(editor.journey?.open, () => setWrong(undefined));
  const form = useDraftSave({ panels, saves }, editor, "transport", window.name);
  const { busy } = form;
  const one = legs.length > 1 ? legs.find((l) => l.id === part) : legs[0]!;
  const name = one ? routeName(one) || "New transport" : journeyName(legs);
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
          openPart(invalid.plan.id);
          setWrong(invalid);
          return window.open(windowFor(invalid.field));
        }
        await saveNewJourney(editor, legs, (part) => {
          openPart(part);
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
          subcategory={(one ?? legs[0]!).mode.type}
          colors={colors}
          disabled={busy}
        />
      }
      state={form}
      action={"Add to " + formatDate(legs[0]!.start.date, { weekday: "long" })}
      submit={submit}
    >
      <JourneyLines
        trip={base}
        legs={legs}
        part={one?.id}
        person={person}
        placed={false}
        window={window}
        wrong={wrong}
        disabled={busy}
        save={(next) => {
          const added = next.find((l) => !legs.some((old) => old.id === l.id));
          change(next);
          window.close();
          if (added) openPart(added.id);
        }}
        saveMode={async (mode, remove, trip) => {
          const next = await keepMode(mode, remove, trip);
          panels.update(editor, { base: next });
          return next;
        }}
        openPart={(next) => {
          window.close();
          openPart(next);
        }}
        removePart={(id) => {
          openPart(undefined);
          change(legs.filter((l) => l.id !== id));
        }}
      />
    </DraftPanel>
  );
}
