"use client";

import { useEffect, useState } from "react";
import { formatDate, journeysFor, transportLeg, type Trip } from "@/lib/model";
import { saveJourney } from "@/lib/planning";
import { NameHeading } from "../library/NameHeading";
import { inspectLegs, type LegCheck } from "../transport/inspectLegs";
import { JourneyLines } from "../transport/JourneyLines";
import { homeRoute, journeyName, type LegDraft, newLeg, routeName } from "../transport/journeyDraft";
import { windowFor } from "../transport/JourneyWindows";
import type { JourneyWindowName } from "../transport/useLegDraft";
import { useOpenWindow } from "../ui/DetailLine";
import { focusVisitField } from "./pageFocus";
import { DraftPanel, type DraftPanelProps, useDraftSave } from "./DraftPanel";

export function NewJourneyPanel(props: DraftPanelProps) {
  const { planner, editor } = props;
  const { account, colors, commitEdit, jump, keepMode, panelFocus, panels } = planner;
  const { setResult, tab, travelerId } = planner;
  const { base, travelerId: person } = editor;
  const [legs, setLegs] = useState(() => [newLeg(editor)]);
  const [part, openPart] = useState<string>();
  const [wrong, setWrong] = useState<LegCheck>();
  const window = useOpenWindow<JourneyWindowName>(undefined, () => setWrong(undefined));
  const form = useDraftSave(planner, editor, "transport", window.name);
  const { busy } = form;
  const one = legs.length > 1 ? legs.find((l) => l.id === part) : legs[0]!;
  const name = one ? routeName(one) || "New transport" : journeyName(legs);
  useEffect(focusVisitField, []);

  function change(next: LegDraft[]) {
    setLegs(next);
    form.clearError();
    panels.touch(editor);
  }
  async function save(next: Trip) {
    const journey = next.journeys.find((j) => !base.journeys.some((old) => old.id === j.id))!;
    const day = legs[0]!.start.date;
    const reveal = () => {
      if (tab === "transport") panelFocus.focusNext({ journeyId: journey.id });
      if (tab !== "agenda") return;
      const visible = journeysFor(next, travelerId).find((j) => j.id === journey.id);
      const timed = visible?.legs.find((l) => !l.pending);
      jump(timed ? transportLeg(next, timed).date : day, timed?.id);
    };
    const saved = await commitEdit(next, base, {
      editor,
      adjust: ({ id }) => {
        openPart(id);
        window.open("when");
      },
      afterShown: reveal,
      theirs: () => panels.discard(editor),
    });
    if (!saved) return;
    panels.sent(editor);
    setResult(journeyName(legs) + " · " + formatDate(day));
  }
  const submit = () =>
    void form.submit(
      () => "",
      async () => {
        const checks = inspectLegs(base, legs, person);
        const invalid = checks.find((c) => c.error);
        if (invalid) {
          openPart(invalid.plan.id);
          setWrong(invalid);
          return window.open(windowFor(invalid.field));
        }
        const plans = checks.map((c) => c.plan);
        await save(saveJourney(base, undefined, plans));
      },
    );
  return (
    <DraftPanel
      {...props}
      label="Add transport"
      title={
        <NameHeading
          name={name}
          kind="transport"
          subcategory={(one ?? legs[0]!).mode.subcategory}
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
        home={homeRoute(base, account.settings.homeAirport, person)}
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
