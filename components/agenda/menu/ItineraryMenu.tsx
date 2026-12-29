"use client";

import type { ReactNode } from "react";
import { BookmarkPlus, CircleDot, type LucideIcon, MapPinPlus, Pencil, Shuffle, Trash2 } from "lucide-react";
import { isPlacedActivity, itemTitle, minuteTime } from "@/lib/model";
import { AddWindow } from "../../adding/AddWindow";
import { taskIcons, verbs } from "../../selection/SelectionBar";
import type { Task } from "../../selection/selection";
import { MenuChoice } from "../../ui/lists/MenuChoice";
import { SeparatePlansIcon, TrainPlus } from "../../ui/marks/toolIcons";
import { visitOffers } from "../../visits/offers";
import { gapLocation } from "../agendaLayout";
import type { BoardState } from "../useAgenda";
import { ContextMenu } from "./ContextMenu";
import type { MenuTarget, OpenMenu } from "./useItineraryMenu";

type TargetOf<K extends MenuTarget["kind"]> = Extract<MenuTarget, { kind: K }>;
type Choose = (act: () => void) => () => void;
type Props<Target> = { agenda: BoardState; target: Target; choose: Choose };

function Row({
  icon: Icon,
  words,
  ...choice
}: {
  icon: LucideIcon;
  words: string;
  danger?: boolean;
  disabled?: boolean;
  choose: () => void;
}) {
  return (
    <MenuChoice mark={<Icon size={16} aria-hidden="true" />} {...choice}>
      {words}
    </MenuChoice>
  );
}

function Tasks({
  agenda,
  ids,
  choose,
  tasks,
}: Omit<Props<never>, "target"> & { ids: string[]; tasks: Task[] }) {
  const { selection, unsavedDetails } = agenda;
  return tasks.map((task) => (
    <Row
      key={task}
      icon={taskIcons[task]}
      words={verbs[task]}
      disabled={!selection || unsavedDetails}
      choose={choose(() => selection?.open(task, ids))}
    />
  ));
}

function ItemRows({ agenda, target: { id }, choose }: Props<TargetOf<"item">>) {
  const { items, onAddOptions, onEdit, onKeepQuick, onPlanSeparately, onRemove, travelerId, trip } = agenda;
  const item = items.find((row) => row.id === id);
  const placed = item && isPlacedActivity(item) && item.category !== "transport" ? item : undefined;
  const offers = placed && visitOffers(trip, placed, travelerId ?? "");
  return (
    <>
      <Row icon={Pencil} words="Edit" choose={choose(() => onEdit?.(id))} />
      <Tasks agenda={agenda} ids={[id]} choose={choose} tasks={["move", "duplicate"]} />
      {offers?.planSeparately && (
        <Row icon={SeparatePlansIcon} words="Plan separately" choose={choose(() => onPlanSeparately?.(id))} />
      )}
      {offers?.addOptions && (
        <Row icon={Shuffle} words="Add options" choose={choose(() => onAddOptions?.(id))} />
      )}
      {offers?.keepQuick && (
        <Row icon={BookmarkPlus} words="Save as activity" choose={choose(() => onKeepQuick?.(id))} />
      )}
      <hr />
      <Row
        icon={Trash2}
        words={offers?.removal ?? "Remove from itinerary"}
        danger
        choose={choose(() => onRemove?.(id))}
      />
    </>
  );
}

function SelectedRows({ agenda, choose }: Omit<Props<never>, "target">) {
  const { selection } = agenda;
  return (
    <>
      <Tasks agenda={agenda} ids={selection!.ids} choose={choose} tasks={["move", "duplicate"]} />
      <hr />
      <Row icon={Trash2} words={verbs.remove} danger choose={choose(() => selection!.open("remove"))} />
    </>
  );
}

function SeparatePlansRows({ agenda, target: { id }, choose }: Props<TargetOf<"separatePlans">>) {
  return (
    <>
      <Row
        icon={SeparatePlansIcon}
        words="Edit separate plans"
        choose={choose(() => agenda.onEditSeparatePlans?.(id))}
      />
      <Tasks agenda={agenda} ids={[id]} choose={choose} tasks={["move", "duplicate"]} />
    </>
  );
}

function FreeTimeRows({ agenda, target, choose }: Props<TargetOf<"freeTime">>) {
  const { menu, onAddDraft, onQuick, onTransport } = agenda;
  const { after, before, day, minute } = target;
  const time = minuteTime(minute);
  return (
    <>
      <Row icon={MapPinPlus} words="New activity" choose={menu.startNaming} />
      <Row icon={CircleDot} words="Quick item" choose={choose(() => onQuick?.(day, time))} />
      <Row
        icon={TrainPlus}
        words="Add transport"
        choose={choose(() => {
          if (before && after)
            onTransport?.(day, time, gapLocation(before, "to"), gapLocation(after, "from"));
          else onAddDraft?.("transport", day, time);
        })}
      />
    </>
  );
}

function rowsOf(agenda: BoardState, { target }: OpenMenu, choose: Choose): [string, ReactNode] {
  if (target.kind === "freeTime")
    return ["Free time", <FreeTimeRows key="free" agenda={agenda} target={target} choose={choose} />];
  const { items, selection } = agenda;
  if (selection?.active && selection.ids.includes(target.id))
    return [
      selection.ids.length + " selected",
      <SelectedRows key="selected" agenda={agenda} choose={choose} />,
    ];
  if (target.kind === "separatePlans")
    return [
      "Separate plans",
      <SeparatePlansRows key="separate" agenda={agenda} target={target} choose={choose} />,
    ];
  const item = items.find((row) => row.id === target.id);
  return [
    item ? itemTitle(item) : "",
    <ItemRows key="item" agenda={agenda} target={target} choose={choose} />,
  ];
}

export function MenuPoint({ agenda }: { agenda: BoardState }) {
  const { anchor, shown } = agenda.menu;
  return (
    shown && (
      <span className="ag-menu-point" data-opens={anchor} style={{ ...shown.at, anchorName: anchor }} />
    )
  );
}

export function ItineraryMenu({ agenda }: { agenda: BoardState }) {
  const { anchor, close, shown } = agenda.menu;
  if (!shown) return null;
  const { target } = shown;
  if (shown.adding && target.kind === "freeTime")
    return (
      <AddWindow
        day={target.day}
        minute={target.minute}
        near={[target.before?.item, target.after?.item]}
        startNaming
        anchor={anchor}
        onClose={close}
      />
    );
  const choose: Choose = (act) => () => {
    close();
    act();
  };
  const [label, rows] = rowsOf(agenda, shown, choose);
  return (
    <ContextMenu key={shown.serial} label={label} anchor={anchor} close={close}>
      {rows}
    </ContextMenu>
  );
}
