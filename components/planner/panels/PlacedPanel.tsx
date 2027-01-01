"use client";

import { useState } from "react";
import { type ItemDraft, itemTitle, type PlacedActivity } from "@/lib/model";
import { canUnplan } from "@/lib/planning";
import { savedDetails } from "../../library/activityDetails";
import { EditProblem } from "../../library/ActivityFields";
import { NameHeading } from "../../library/NameHeading";
import { useOpenWindow } from "../../ui/windows/DetailLine";
import { lookOf } from "../../ui/items";
import { InsideQuestion } from "../../visits/InsideQuestion";
import { useParents } from "../../visits/useParents";
import { VisitLines, type VisitWindowName } from "../../visits/VisitLines";
import { ItemPanel } from "./ItemPanel";
import { RemoveVisit } from "../removals/RemoveVisit";
import type { Planner } from "../usePlanner";
import type { PlacedTarget } from "./useVisitPanels";
import { sure } from "@/lib/sure";

export function PlacedPanel({
  view,
  panels,
  openers,
  saving,
  changes,
  notices,
  library,
  interest,
  status,
  target,
  placed,
}: Pick<
  Planner,
  "view" | "panels" | "openers" | "saving" | "changes" | "notices" | "library" | "interest" | "status"
> & {
  target: PlacedTarget;
  placed: PlacedActivity;
}) {
  const { colors, identity, travelerId, trip } = view;
  const { edit, planSeparately } = openers;
  const { busy } = saving;
  const { changeVisit, keepQuick } = changes;
  const { report } = notices;
  const { edits } = library;
  const { renderInterest } = interest;
  const { id } = placed;
  const window = useOpenWindow<VisitWindowName>(target.open, panels.settled);
  const [removing, setRemoving] = useState(false);
  const [emptying, setEmptying] = useState(false);
  const { inside } = useParents(trip, id);
  const quick = !!placed.itineraryOnly;
  const [opened, openOption] = useState<string>();
  const options = placed.kind === "visit" ? placed.options : undefined;
  const option = options?.find((o) => o.id === opened);
  const title = option?.title ?? itemTitle(placed);
  const named = placed.kind !== "visit" || !placed.primaryOptionId || option;
  const activity = options && !option ? undefined : edits.find(option?.id ?? sure(placed.activityId));
  const details = activity && savedDetails(trip, activity, edits);

  const change = (item: ItemDraft) =>
    void changeVisit(item, trip).catch((e: unknown) => report("change " + title, e));
  function changeHolds(holds: boolean) {
    if (holds)
      change({
        ...placed,
        kind: "visit",
        holds,
        time: placed.time ?? "09:00",
        endTime: placed.endTime ?? "10:00",
      });
    else if (inside.some(canUnplan)) setEmptying(true);
    else change({ ...placed, holds: undefined });
  }
  return (
    <ItemPanel
      panels={panels}
      saving={saving}
      status={status}
      id={id}
      label={title}
      title={
        <NameHeading
          key={option?.id}
          name={details?.values.title.trim() || title}
          kind={activity && !quick ? activity.kind : lookOf(placed)}
          subcategory={activity?.subcategory}
          colors={colors}
          disabled={busy}
          rename={
            named
              ? (name) => {
                  if (details) details.change({ title: name });
                  else if (name.trim()) change({ ...placed, title: name });
                }
              : undefined
          }
        />
      }
      problem={activity && <EditProblem activity={activity} edits={edits} busy={busy} />}
      beside={
        <>
          {" "}
          {emptying && (
            <InsideQuestion
              inside={inside}
              close={() => setEmptying(false)}
              answer={(answer) => {
                setEmptying(false);
                change({ ...placed, holds: undefined, inside: answer });
              }}
            />
          )}
          {removing && (
            <RemoveVisit
              view={view}
              saving={saving}
              changes={changes}
              placed={placed}
              close={() => setRemoving(false)}
            />
          )}
        </>
      }
    >
      <VisitLines
        trip={trip}
        item={placed}
        placed={placed}
        details={quick ? undefined : details}
        option={option?.id}
        openOption={(next) => {
          window.close();
          openOption(next);
        }}
        travelerId={travelerId}
        selfId={identity}
        window={window}
        unsaved={target.unsaved}
        base={target.base}
        disabled={busy}
        save={(item, base) =>
          changeVisit(item, base, {
            afterShown: window.close,
            reopen: () => panels.switchTo({ kind: "placed", id, open: window.name, unsaved: item, base }),
          })
        }
        act={change}
        changeHolds={changeHolds}
        renderInterest={renderInterest}
        openItem={edit}
        separate={(mode) => planSeparately(placed.id, mode)}
        keepQuick={() => void keepQuick(placed)}
        remove={() => setRemoving(true)}
      />
    </ItemPanel>
  );
}
