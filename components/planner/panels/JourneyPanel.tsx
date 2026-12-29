"use client";

import { useState } from "react";
import { type Journey, periodLabel, transportLeg, type Trip } from "@/lib/model";
import { saveJourney } from "@/lib/planning";
import { NameHeading } from "../../library/NameHeading";
import { inspectLegs } from "../../transport/inspectLegs";
import { JourneyLines } from "../../transport/JourneyLines";
import { journeyName, type LegDraft, savedLegs } from "../../transport/journeyDraft";
import { nightChanges } from "../../transport/nightChanges";
import { journeyOf, type JourneyWindowName } from "../../transport/useLegDraft";
import { useOpenWindow } from "../../ui/windows/DetailLine";
import { RemoveDialog } from "../../ui/windows/RemoveDialog";
import { ItemPanel } from "./ItemPanel";
import type { Planner } from "../usePlanner";
import type { JourneyTarget } from "./useVisitPanels";

export function JourneyPanel({
  view,
  page,
  panels,
  saves,
  changes,
  notices,
  status,
  target,
  journey,
}: Pick<Planner, "view" | "page" | "panels" | "saves" | "changes" | "notices" | "status"> & {
  target: JourneyTarget;
  journey: Journey;
}) {
  const { colors, planningFor } = view;
  const { panelFocus } = panels;
  const { busy } = saves;
  const { changeJourney, keepMode } = changes;
  const { travelerId, trip } = view;
  const { tab } = page;
  const { removeJourney } = changes;
  const { report } = notices;
  const { id } = journey;
  const [part, openPart] = useState(target.part);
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
      afterShown: () => {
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
    <ItemPanel
      panels={panels}
      saves={saves}
      status={status}
      id={id}
      label={name}
      title={
        <NameHeading
          name={name}
          kind="transport"
          subcategory={(one ?? legs[0]!).mode.type}
          colors={colors}
          disabled={busy}
        />
      }
      beside={
        <>
          {" "}
          {removing && asked && (
            <RemoveDialog
              name={name}
              busy={busy}
              close={() => setRemoving(undefined)}
              remove={async () => {
                setRemoving(undefined);
                if (left.length) {
                  openPart(undefined);
                  return save(left, trip).catch((e: unknown) => report("remove " + name, e));
                }
                if (tab === "transport") panelFocus.focusNext({ journey: undefined });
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
                      {[label, booking.reference, ticket && periodLabel(ticket, true)]
                        .filter(Boolean)
                        .join(" · ")}{" "}
                      · Your booking won’t be canceled.
                    </strong>
                  )
                );
              })}
            </RemoveDialog>
          )}
        </>
      }
    >
      <JourneyLines
        trip={trip}
        legs={legs}
        part={one?.id}
        person={person}
        placed
        window={window}
        unsaved={target.unsaved && target.base && { legs: target.unsaved, base: target.base }}
        disabled={busy}
        save={save}
        saveMode={keepMode}
        openPart={(next) => {
          window.close();
          openPart(next);
        }}
        remove={() => setRemoving({})}
        removePart={(part) => setRemoving({ part })}
      />
    </ItemPanel>
  );
}
