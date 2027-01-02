"use client";

import { useRef, useState } from "react";
import { type LegId, type Transport, transportLeg, type Trip } from "@/lib/model";
import { saveTransport } from "@/lib/planning";
import { NameHeading } from "../../library/NameHeading";
import { inspectLegs } from "../../transport/inspectLegs";
import { SeveralLegs } from "../../transport/SeveralLegs";
import { TransportLines } from "../../transport/TransportLines";
import { transportName, type LegDraft, savedLegs } from "../../transport/transportDraft";
import { transportOf, type TransportWindowName } from "../../transport/useLegDraft";
import { useLegs } from "../../transport/useLegs";
import { useOpenLegs } from "../../transport/useOpenLegs";
import { useSavingLegs } from "../../transport/useSavingLegs";
import { useProblem } from "../../ui/fields/useProblem";
import { useOpenWindow } from "../../ui/windows/useOpenWindow";
import { ItemPanel } from "./ItemPanel";
import { RemoveTransport } from "../removals/RemoveTransport";
import type { Planner } from "../usePlanner";
import type { TransportTarget } from "./useVisitPanels";
import { firstOf } from "@/lib/sure";

const travelersOnly = (name?: TransportWindowName) => (name === "travelers" ? name : undefined);

export function TransportPanel({
  view,
  page,
  panels,
  saving,
  changes,
  notices,
  status,
  target,
  transport,
}: Pick<Planner, "view" | "page" | "panels" | "saving" | "changes" | "notices" | "status"> & {
  target: TransportTarget;
  transport: Transport;
}) {
  const { panelFocus } = panels;
  const { busy } = saving;
  const { changeTransport, keepMode, removeTransport } = changes;
  const { colors, travelerId, trip } = view;
  const { tab } = page;
  const { report } = notices;
  const { id } = transport;
  const [removing, setRemoving] = useState<{ legId?: LegId }>();
  const legs = savedLegs(trip, transport);
  const unsaved = target.unsaved && target.base && { legs: target.unsaved, trip: target.base };
  const many = (unsaved?.legs ?? legs).length > 1;
  const window = useOpenWindow<TransportWindowName>(
    many ? travelersOnly(target.open) : target.open,
    panels.settled,
  );
  const draft = useLegs({
    source: { trip, legs },
    person: travelerId,
    unsaved: many && !travelersOnly(target.open) ? unsaved : undefined,
    keepMode,
  });
  const list = useRef<HTMLOListElement>(null);
  const problem = useProblem(list);
  const plansOf = (base: Trip, next: LegDraft[]) => inspectLegs(base, next, travelerId).map((c) => c.plan);

  const save = (next: LegDraft[], base: Trip, afterShown?: () => void) =>
    changeTransport(saveTransport(base, transportOf(base, next), plansOf(base, next)), base, id, {
      afterShown: afterShown ?? window.close,
      reopen: () =>
        panels.switchTo({
          kind: "transport",
          id,
          legId: openLegs.open.at(-1),
          open: window.name,
          unsaved: next,
          base,
        }),
    });
  const keep = useSavingLegs({
    draft,
    person: travelerId,
    list,
    problem,
    save,
  });
  const openLegs = useOpenLegs({
    draft,
    list,
    first: target.legId ? [target.legId] : [],
    closed: () => void keep(),
  });
  const several = draft.legs.length > 1;
  const name = several ? transportName(draft.legs) : transportLeg(trip, firstOf(transport.legs)).label;
  const left = removing?.legId ? legs.filter((l) => l.id !== removing.legId) : [];

  function removeLeg(legId: LegId) {
    problem.clear();
    if (legs.some((l) => l.id === legId)) return setRemoving({ legId });
    draft.remove(legId);
    draft.settle();
    void keep();
  }
  const remove = () => setRemoving({});
  return (
    <ItemPanel
      panels={panels}
      saving={saving}
      status={status}
      id={id}
      label={name}
      title={
        <NameHeading
          name={name}
          kind="transport"
          subcategory={firstOf(draft.legs).mode.type}
          colors={colors}
          disabled={busy}
        />
      }
      beside={
        <>
          {" "}
          {removing && (
            <RemoveTransport
              view={view}
              saving={saving}
              transport={transport}
              name={removing.legId ? transportName(legs.filter((l) => l.id === removing.legId)) : name}
              left={left}
              close={() => setRemoving(undefined)}
              remove={async () => {
                const { legId } = removing;
                if (legId && left.length)
                  return save(left, trip, () => {
                    draft.remove(legId);
                    draft.settle();
                  }).catch((e: unknown) => report("remove " + name, e));
                if (tab === "transport") panelFocus.focusNext({ transport: undefined });
                await removeTransport(transport);
              }}
            />
          )}
        </>
      }
    >
      {several ? (
        <SeveralLegs
          saved={trip}
          draft={draft}
          openLegs={openLegs}
          problem={problem}
          list={list}
          window={window}
          form={{
            person: travelerId,
            placed: true,
            unsaved: draft.typed,
            save: (next, base) =>
              save(next, base, () => {
                window.close();
                draft.reset();
              }),
            saveMode: keepMode,
          }}
          disabled={busy}
          removeLeg={removeLeg}
          remove={remove}
        />
      ) : (
        <TransportLines
          trip={trip}
          leg={firstOf(legs)}
          person={travelerId}
          placed
          window={window}
          unsaved={unsaved && { legs: unsaved.legs, base: unsaved.trip }}
          disabled={busy}
          save={save}
          saveMode={keepMode}
          addConnection={() => openLegs.add(firstOf(legs).id)}
          addBefore={() => openLegs.add()}
          remove={remove}
        />
      )}
    </ItemPanel>
  );
}
