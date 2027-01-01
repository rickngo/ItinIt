"use client";

import { BookmarkPlus, CalendarSearch, Pencil, Shuffle, Trash2 } from "lucide-react";
import { type ItemId, type SelectedId, isPlacedActivity } from "@/lib/model";
import { taskIcons, verbs } from "../../selection/SelectionBar";
import type { Task } from "../../selection/selection";
import { MenuRow } from "../../ui/lists/MenuRow";
import { SeparatePlansIcon } from "../../ui/marks/toolIcons";
import { visitOffers } from "../../visits/offers";
import type { BoardState } from "../useAgenda";

export type Choose = (act: () => void) => () => void;

export function TaskRows({
  selection,
  unsavedDetails,
  ids,
  choose,
  tasks,
}: Pick<BoardState, "selection" | "unsavedDetails"> & { ids: SelectedId[]; choose: Choose; tasks: Task[] }) {
  return tasks.map((task) => (
    <MenuRow
      key={task}
      icon={taskIcons[task]}
      words={verbs[task]}
      disabled={!selection || unsavedDetails}
      choose={choose(() => selection?.open(task, ids))}
    />
  ));
}

/** What can be done with something planned, on the calendar and in the lists. */
export function ItemRows({
  id,
  together = [id],
  choose,
  onView,
  ...plan
}: Pick<
  BoardState,
  | "items"
  | "trip"
  | "travelerId"
  | "selection"
  | "unsavedDetails"
  | "onAddOptions"
  | "onEdit"
  | "onKeepQuick"
  | "onPlanSeparately"
  | "onRemove"
> & {
  id: ItemId;
  /** Every leg, when the row stands for all of them. */
  together?: SelectedId[];
  choose: Choose;
  /** Only where the itinerary isn’t on the screen. */
  onView?: () => void;
}) {
  const { items, onAddOptions, onEdit, onKeepQuick, onPlanSeparately, onRemove } = plan;
  const { selection, travelerId, trip, unsavedDetails } = plan;
  const item = items.find((row) => row.id === id);
  const placed = item && isPlacedActivity(item) ? item : undefined;
  const offers = placed && visitOffers(trip, placed, travelerId);
  return (
    <>
      <MenuRow icon={Pencil} words="Edit" choose={choose(() => onEdit?.(id))} />
      <TaskRows {...{ selection, unsavedDetails, choose }} ids={together} tasks={["move", "duplicate"]} />
      {placed && offers?.planSeparately && (
        <MenuRow
          icon={SeparatePlansIcon}
          words="Plan separately"
          choose={choose(() => onPlanSeparately?.(placed.id))}
        />
      )}
      {placed && offers?.addOptions && (
        <MenuRow icon={Shuffle} words="Add options" choose={choose(() => onAddOptions?.(placed.id))} />
      )}
      {placed && offers?.keepQuick && (
        <MenuRow
          icon={BookmarkPlus}
          words="Save as activity"
          choose={choose(() => onKeepQuick?.(placed.id))}
        />
      )}
      {onView && <MenuRow icon={CalendarSearch} words="View on itinerary" choose={choose(onView)} />}
      <hr />
      <MenuRow
        icon={Trash2}
        words={offers?.removal ?? "Remove from itinerary"}
        danger
        choose={choose(() => onRemove?.(id))}
      />
    </>
  );
}
