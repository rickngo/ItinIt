"use client";

import { useState } from "react";
import { endpointLabel, type Journey, transportLeg, type Trip } from "@/lib/model";
import { saveJourney } from "@/lib/planning";
import { NameHeading } from "../library/NameHeading";
import { PanelHeader } from "../library/PanelHeader";
import { inspectLegs } from "../transport/inspectLegs";
import { JourneyLines } from "../transport/JourneyLines";
import { journeyName, type LegDraft, savedLegs } from "../transport/journeyDraft";
import { nightChanges } from "../transport/nightChanges";
import { journeyOf, type JourneyWindowName } from "../transport/useLegDraft";
import { useOpenWindow } from "../ui/DetailLine";
import { RemoveDialog } from "../ui/RemoveDialog";
import type { Planner } from "./usePlanner";
import type { JourneyTarget } from "./useVisitPanels";

/** Transport on the itinerary. It always shows the plan as it is, and saves one line at a time. */
export function JourneyPanel({
  planner,
  target,
  journey,
}: {
  planner: Planner;
  target: JourneyTarget;
  journey: Journey;
}) {
  const { changeJourney, colors, disabled, keepMode, panelFocus, panels, planningFor } = planner;
  const { removeJourney, report, tab, travelerId, trip } = planner;
  const { id } = journey;
  const [part, openPart] = useState(target.part);
  // The part that is asked about, or all of them.
  const [removing, setRemoving] = useState<{ part?: string }>();
  const window = useOpenWindow<JourneyWindowName>(target.open, panels.settled);
  const legs = savedLegs(trip, journey, travelerId);
  const one = legs.length > 1 ? legs.find((l) => l.id === part) : legs[0]!;
  const link = journey.legs.find((l) => l.id === one?.id);
  const name = link ? transportLeg(trip, link).label : journeyName(legs);
  const person = planningFor.id;
  const plansOf = (base: Trip, next: LegDraft[]) => inspectLegs(base, next, person).map((c) => c.plan);

  const save = (next: LegDraft[], base: Trip) => {
    const added = next.find((l) => !legs.some((old) => old.id === l.id));
    return changeJourney(saveJourney(base, journeyOf(base, next), plansOf(base, next)), base, id, {
      shown: () => {
        window.close();
        if (added) openPart(added.id);
      },
      reopen: () =>
        panels.switchTo({ kind: "journey", id, part: one?.id, open: window.name, unsaved: next, base }),
    });
  };
  const left = removing?.part ? legs.filter((l) => l.id !== removing.part) : [];
  const asked = removing && journey.legs.filter((l) => !left.some((leg) => leg.id === l.id));
  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-label={name}
      data-entry={id}
      className="activity-panel visit-panel"
    >
      <PanelHeader
        title={
          <NameHeading
            name={name}
            kind="transport"
            subcategory={(one ?? legs[0]!).mode.subcategory}
            colors={colors}
            disabled={disabled}
          />
        }
        close={() => {
          panels.switchTo();
          if (tab === "transport") panelFocus.focusNext({ journeyId: id });
        }}
        disabled={disabled}
      />
      <div className="form">
        <div className="panel-inputs">
          <JourneyLines
            trip={trip}
            legs={legs}
            part={one?.id}
            person={person}
            placed
            window={window}
            unsaved={target.unsaved && target.base && { legs: target.unsaved, base: target.base }}
            disabled={disabled}
            save={save}
            saveMode={keepMode}
            openPart={(next) => {
              window.close();
              openPart(next);
            }}
            remove={() => setRemoving({})}
            removePart={(part) => setRemoving({ part })}
          />
        </div>
      </div>
      {removing && asked && (
        <RemoveDialog
          name={name}
          busy={disabled}
          close={() => setRemoving(undefined)}
          remove={async () => {
            // The panel leaves the screen while this saves, so its question goes first.
            setRemoving(undefined);
            if (left.length) {
              openPart(undefined);
              return save(left, trip).catch((e: unknown) => report("remove " + name, e));
            }
            if (tab === "transport") panelFocus.focusNext({});
            await removeJourney(journey);
          }}
        >
          {nightChanges(trip, journey, plansOf(trip, left)).map((text) => (
            <p key={text}>{text}</p>
          ))}
          {asked.map((link) => {
            const { booking, label, ticket } = transportLeg(trip, link);
            return (
              booking && (
                <strong key={link.id}>
                  {[
                    label,
                    booking.reference,
                    ticket && endpointLabel(ticket.start) + " – " + endpointLabel(ticket.end),
                  ]
                    .filter(Boolean)
                    .join(" · ")}{" "}
                  · Your booking won’t be canceled.
                </strong>
              )
            );
          })}
        </RemoveDialog>
      )}
    </section>
  );
}
