"use client";

import { CalendarPlus, Pencil, Trash2 } from "lucide-react";
import type { AgendaItem, SavedActivity } from "@/lib/model";
import { MenuRow } from "../ui/lists/MenuRow";
import type { ActivityActions } from "./activityActions";
import { visitsTo } from "./activityRows";

export function SavedMenuRows({
  activity,
  items,
  actions,
  choose,
  remove,
}: {
  activity: SavedActivity;
  items: AgendaItem[];
  actions: ActivityActions;
  choose: (act: () => void) => () => void;
  remove: () => void;
}) {
  const adding =
    activity.kind === "stay"
      ? "Add stay"
      : visitsTo(items, activity.id).length
        ? "Add another visit"
        : "Schedule";
  return (
    <>
      <MenuRow icon={Pencil} words="Edit" choose={choose(() => actions.details(activity.id))} />
      <MenuRow icon={CalendarPlus} words={adding} choose={choose(() => actions.schedule(activity))} />
      <hr />
      <MenuRow icon={Trash2} words="Delete from library" danger choose={choose(remove)} />
    </>
  );
}
