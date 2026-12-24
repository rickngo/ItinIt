"use client";

import { useEffect, useState } from "react";
import { formatDate, journeysFor, transportLeg, type Trip } from "@/lib/model";
import { saveJourney } from "@/lib/planning";
import { NameHeading } from "../library/NameHeading";
import { PanelHeader } from "../library/PanelHeader";
import { inspectLegs, type LegCheck } from "../transport/inspectLegs";
import { JourneyLines } from "../transport/JourneyLines";
import { homeRoute, journeyName, type LegDraft, newLeg, routeName } from "../transport/journeyDraft";
import { windowFor } from "../transport/JourneyWindows";
import type { JourneyWindowName } from "../transport/useLegDraft";
import { useOpenWindow } from "../ui/DetailLine";
import { message } from "../ui/message";
import { focusVisitField } from "./pageFocus";
import type { Planner } from "./usePlanner";
import type { VisitEditor } from "./useVisitPanels";

/** New transport. The same lines as later, kept as a draft until it is added. */
export function NewJourneyPanel({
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
  const { account, colors, commitEdit, disabled, jump, keepMode, panelFocus, panels } = planner;
  const { sentForm, setResult, tab, travelerId } = planner;
  const { base, travelerId: person } = editor;
  const [legs, setLegs] = useState(() => [newLeg(editor)]);
  const [part, openPart] = useState<string>();
  const [wrong, setWrong] = useState<LegCheck>();
  const [error, setError] = useState("");
  const window = useOpenWindow<JourneyWindowName>(undefined, () => setWrong(undefined));
  const one = legs.length > 1 ? legs.find((l) => l.id === part) : legs[0]!;
  const name = one ? routeName(one) || "New transport" : journeyName(legs);
  const busy = disabled || !!editor.saving;
  useEffect(focusVisitField, []);

  function change(next: LegDraft[]) {
    setLegs(next);
    setError("");
    panels.update(editor, {});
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
      shown: reveal,
      theirs: () => panels.discard(editor),
    });
    if (!saved) return;
    sentForm(editor);
    setResult(journeyName(legs) + " · " + formatDate(day));
  }
  async function submit() {
    // A window that is still open has something to correct.
    if (busy || window.name) return;
    const checks = inspectLegs(base, legs, person);
    const invalid = checks.find((c) => c.error);
    if (invalid) {
      openPart(invalid.plan.id);
      setWrong(invalid);
      return window.open(windowFor(invalid.field));
    }
    setError("");
    try {
      await save(
        saveJourney(
          base,
          undefined,
          checks.map((c) => c.plan),
        ),
      );
    } catch (e) {
      panels.update(editor, { failed: true });
      setError(message(e, "Couldn’t save this transport. Try again."));
      panelFocus.focusNext("retry");
    }
  }
  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-label="Add transport"
      hidden={editor !== panels.active}
      className="activity-panel visit-panel"
    >
      <PanelHeader
        title={
          <NameHeading
            name={name}
            kind="transport"
            subcategory={(one ?? legs[0]!).mode.subcategory}
            colors={colors}
            disabled={busy}
          />
        }
        close={close}
        dirty={editor.dirty}
        disabled={busy}
      />
      <div className="form" aria-busy={busy}>
        <div className="panel-inputs">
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
        </div>
        <footer>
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
            {editor.saving ? "Saving…" : "Add to " + formatDate(legs[0]!.start.date, { weekday: "long" })}
          </button>
        </footer>
      </div>
    </section>
  );
}
