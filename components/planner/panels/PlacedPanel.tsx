"use client";

import { type ComponentProps, useState } from "react";
import { type ItemDraft, itemTitle, type PlacedActivity } from "@/lib/model";
import { canUnplan } from "@/lib/planning";
import { savedDetails } from "../../library/activityDetails";
import { EditProblem } from "../../library/ActivityFields";
import { NameHeading } from "../../library/NameHeading";
import { useOpenWindow } from "../../ui/windows/useOpenWindow";
import { lookOf } from "../../ui/items";
import { InsideQuestion } from "../../visits/InsideQuestion";
import { useParents } from "../../visits/useParents";
import { VisitLines, type VisitWindowName } from "../../visits/VisitLines";
import { ItemPanel } from "./ItemPanel";
import { RemoveVisit } from "../removals/RemoveVisit";
import type { Planner } from "../usePlanner";
import type { PlacedTarget } from "./useVisitPanels";
import { sure } from "@/lib/sure";

type Lines = ComponentProps<typeof VisitLines>;

function PlacedLines({
  view,
  panels,
  openers,
  saving,
  changes,
  interest,
  target,
  placed,
  window,
  change,
  changeHolds,
  details,
  option,
  openOption,
  remove,
}: Pick<Planner, "view" | "panels" | "openers" | "saving" | "changes" | "interest"> & {
  target: PlacedTarget;
  placed: PlacedActivity;
  change: Lines["act"];
  openOption: NonNullable<Lines["openOption"]>;
} & Pick<Lines, "window" | "changeHolds" | "details" | "option" | "remove">) {
  return (
    <VisitLines
      trip={view.trip}
      item={placed}
      placed={placed}
      details={details}
      option={option}
      openOption={(next) => {
        window.close();
        openOption(next);
      }}
      travelerId={view.travelerId}
      selfId={view.identity}
      window={window}
      unsaved={target.unsaved}
      base={target.base}
      disabled={saving.busy}
      save={(item, base) =>
        changes.changeVisit(item, base, {
          afterShown: window.close,
          reopen: () =>
            panels.switchTo({ kind: "placed", id: placed.id, open: window.name, unsaved: item, base }),
        })
      }
      act={change}
      changeHolds={changeHolds}
      renderInterest={interest.renderInterest}
      openItem={openers.edit}
      separate={(mode) => openers.planSeparately(placed.id, mode)}
      keepQuick={() => void changes.keepQuick(placed)}
      remove={remove}
    />
  );
}

function withHolds(placed: PlacedActivity, holds: boolean): ItemDraft {
  if (!holds) return { ...placed, holds: undefined };
  const { time = "09:00", endTime = "10:00" } = placed;
  return { ...placed, kind: "visit", holds, time, endTime };
}

function shownOption(placed: PlacedActivity, opened?: string) {
  if (placed.kind !== "visit") return { renames: true };
  const option = placed.options?.find((o) => o.id === opened);
  return { options: placed.options, option, renames: !placed.primaryOptionId || !!option };
}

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
  const { colors, trip } = view;
  const { edits } = library;
  const window = useOpenWindow<VisitWindowName>(target.open, panels.settled);
  const [removing, setRemoving] = useState(false);
  const [emptying, setEmptying] = useState(false);
  const { inside } = useParents(trip, placed.id);
  const quick = !!placed.itineraryOnly;
  const [opened, openOption] = useState<string>();
  const { options, option, renames } = shownOption(placed, opened);
  const title = option?.title ?? itemTitle(placed);
  const activity = options && !option ? undefined : edits.find(option?.id ?? sure(placed.activityId));
  const details = activity && savedDetails(trip, activity, edits);

  const change = (item: ItemDraft) =>
    void changes.changeVisit(item, trip).catch((e: unknown) => notices.report("change " + title, e));
  function changeHolds(holds: boolean) {
    if (!holds && inside.some(canUnplan)) setEmptying(true);
    else change(withHolds(placed, holds));
  }
  return (
    <ItemPanel
      panels={panels}
      saving={saving}
      status={status}
      id={placed.id}
      label={title}
      title={
        <NameHeading
          key={option?.id}
          name={details?.values.title.trim() || title}
          kind={activity && !quick ? activity.kind : lookOf(placed)}
          subcategory={activity?.subcategory}
          colors={colors}
          disabled={saving.busy}
          rename={
            renames
              ? (name) => {
                  if (details) details.change({ title: name });
                  else if (name.trim()) change({ ...placed, title: name });
                }
              : undefined
          }
        />
      }
      problem={activity && <EditProblem activity={activity} edits={edits} busy={saving.busy} />}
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
      <PlacedLines
        {...{ view, panels, openers, saving, changes, interest, target, placed, window, change, changeHolds }}
        details={quick ? undefined : details}
        option={option?.id}
        openOption={openOption}
        remove={() => setRemoving(true)}
      />
    </ItemPanel>
  );
}
