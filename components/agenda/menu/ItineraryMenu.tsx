"use client";

import type { ReactNode } from "react";
import { CircleDot, MapPinPlus, Trash2 } from "lucide-react";
import { itemTitle, minuteTime } from "@/lib/model";
import { AddWindow } from "../../adding/AddWindow";
import type { Selection } from "../../selection/selection";
import { verbs } from "../../selection/SelectionBar";
import { MenuRow } from "../../ui/lists/MenuRow";
import { SeparatePlansIcon, TrainPlus } from "../../ui/marks/toolIcons";
import { ContextMenu } from "../../ui/windows/ContextMenu";
import { gapLocation } from "../agendaLayout";
import type { BoardState } from "../useAgenda";
import { type Choose, ItemRows, TaskRows } from "./ItemRows";
import type { MenuTarget } from "./useItineraryMenu";

type TargetOf<K extends MenuTarget["kind"]> = Extract<MenuTarget, { kind: K }>;
type Props<Target> = { agenda: BoardState; target: Target; choose: Choose };

function SelectedRows({
  agenda,
  selection,
  choose,
}: Omit<Props<never>, "target"> & { selection: Selection }) {
  return (
    <>
      <TaskRows {...agenda} ids={selection.ids} choose={choose} tasks={["move", "duplicate"]} />
      <hr />
      <MenuRow icon={Trash2} words={verbs.remove} danger choose={choose(() => selection.open("remove"))} />
    </>
  );
}

function SeparatePlansRows({ agenda, target: { id }, choose }: Props<TargetOf<"separatePlans">>) {
  return (
    <>
      <MenuRow
        icon={SeparatePlansIcon}
        words="Edit separate plans"
        choose={choose(() => agenda.onEditSeparatePlans?.(id))}
      />
      <TaskRows {...agenda} ids={[id]} choose={choose} tasks={["move", "duplicate"]} />
    </>
  );
}

function FreeTimeRows({ agenda, target, choose }: Props<TargetOf<"freeTime">>) {
  const { menu, onAddDraft, onQuick, onTransport } = agenda;
  const { after, before, day, minute } = target;
  const time = minuteTime(minute);
  return (
    <>
      <MenuRow icon={MapPinPlus} words="New activity" choose={menu.startNaming} />
      <MenuRow icon={CircleDot} words="Quick item" choose={choose(() => onQuick?.(day, time))} />
      <MenuRow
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

function rowsOf(agenda: BoardState, target: MenuTarget, choose: Choose): [string, ReactNode] {
  if (target.kind === "freeTime")
    return ["Free time", <FreeTimeRows key="free" agenda={agenda} target={target} choose={choose} />];
  const { items, selection } = agenda;
  if (selection?.active && selection.ids.includes(target.id))
    return [
      selection.ids.length + " selected",
      <SelectedRows key="selected" agenda={agenda} selection={selection} choose={choose} />,
    ];
  if (target.kind === "separatePlans")
    return [
      "Separate plans",
      <SeparatePlansRows key="separate" agenda={agenda} target={target} choose={choose} />,
    ];
  const item = items.find((row) => row.id === target.id);
  return [item ? itemTitle(item) : "", <ItemRows key="item" {...agenda} id={target.id} choose={choose} />];
}

export function ItineraryMenu({ agenda }: { agenda: BoardState }) {
  const { adding, anchor, close, shown } = agenda.menu;
  if (!shown) return null;
  const { target } = shown;
  if (adding && target.kind === "freeTime")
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
  const [label, rows] = rowsOf(agenda, target, choose);
  return (
    <ContextMenu key={shown.serial} label={label} anchor={anchor} close={close}>
      {rows}
    </ContextMenu>
  );
}
