"use client";

import { useState } from "react";
import { type Transport, periodLabel, transportLeg, type Trip } from "@/lib/model";
import { saveTransport } from "@/lib/planning";
import { NameHeading } from "../../library/NameHeading";
import { inspectLegs } from "../../transport/inspectLegs";
import { TransportLines } from "../../transport/TransportLines";
import { transportName, type LegDraft, savedLegs } from "../../transport/transportDraft";
import { nightChanges } from "../../transport/nightChanges";
import { transportOf, type TransportWindowName } from "../../transport/useLegDraft";
import { useOpenWindow } from "../../ui/windows/DetailLine";
import { RemoveDialog } from "../../ui/windows/RemoveDialog";
import { ItemPanel } from "./ItemPanel";
import type { Planner } from "../usePlanner";
import type { TransportTarget } from "./useVisitPanels";

export function TransportPanel({
  view,
  page,
  panels,
  saves,
  changes,
  notices,
  status,
  target,
  transport,
}: Pick<Planner, "view" | "page" | "panels" | "saves" | "changes" | "notices" | "status"> & {
  target: TransportTarget;
  transport: Transport;
}) {
  const { colors, planningFor } = view;
  const { panelFocus } = panels;
  const { busy } = saves;
  const { changeTransport, keepMode } = changes;
  const { travelerId, trip } = view;
  const { tab } = page;
  const { removeTransport } = changes;
  const { report } = notices;
  const { id } = transport;
  const [legId, openLeg] = useState(target.legId);
  const [removing, setRemoving] = useState<{ legId?: string }>();
  const window = useOpenWindow<TransportWindowName>(target.open, panels.settled);
  const legs = savedLegs(trip, transport, travelerId);
  const one = legs.length > 1 ? legs.find((l) => l.id === legId) : legs[0]!;
  const link = transport.legs.find((l) => l.id === one?.id);
  const name = link ? transportLeg(trip, link).label : transportName(legs);
  const person = planningFor.id;
  const plansOf = (base: Trip, next: LegDraft[]) => inspectLegs(base, next, person).map((c) => c.plan);

  const save = (next: LegDraft[], base: Trip) => {
    const added = next.find((l) => !legs.some((old) => old.id === l.id));
    return changeTransport(saveTransport(base, transportOf(base, next), plansOf(base, next)), base, id, {
      afterShown: () => {
        window.close();
        if (added) openLeg(added.id);
      },
      reopen: () =>
        panels.switchTo({ kind: "transport", id, legId: one?.id, open: window.name, unsaved: next, base }),
    });
  };
  const left = removing?.legId ? legs.filter((l) => l.id !== removing.legId) : [];
  const asked = removing && transport.legs.filter((l) => !left.some((leg) => leg.id === l.id));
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
                  openLeg(undefined);
                  return save(left, trip).catch((e: unknown) => report("remove " + name, e));
                }
                if (tab === "transport") panelFocus.focusNext({ transport: undefined });
                await removeTransport(transport);
              }}
            >
              {nightChanges(trip, transport, plansOf(trip, left)).map((text) => (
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
      <TransportLines
        trip={trip}
        legs={legs}
        legId={one?.id}
        person={person}
        placed
        window={window}
        unsaved={target.unsaved && target.base && { legs: target.unsaved, base: target.base }}
        disabled={busy}
        save={save}
        saveMode={keepMode}
        openLeg={(next) => {
          window.close();
          openLeg(next);
        }}
        remove={() => setRemoving({})}
        removeLeg={(legId) => setRemoving({ legId })}
      />
    </ItemPanel>
  );
}
