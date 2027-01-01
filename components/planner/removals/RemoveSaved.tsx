"use client";

import type { SavedActivity } from "@/lib/model";
import { visitsTo } from "../../library/activityRows";
import { RemoveDialog } from "../../ui/windows/RemoveDialog";
import type { Planner } from "../usePlanner";

export function RemoveSaved({
  view: { items, trip },
  saving: { busy },
  library: { actions },
  activity: { id, kind, name },
  close,
}: Pick<Planner, "view" | "saving" | "library"> & { activity: SavedActivity; close: () => void }) {
  const inUse =
    kind === "stay"
      ? trip.stays.some((stay) => stay.options.some((option) => option.activityId === id)) && "stays"
      : visitsTo(items, id).length > 0 && "visits";
  return (
    <RemoveDialog
      verb="Delete"
      name={name}
      busy={busy}
      blocked={!!inUse}
      close={close}
      remove={async () => {
        await actions.remove(id);
        close();
      }}
    >
      {inUse && <p>Remove its {inUse} first.</p>}
    </RemoveDialog>
  );
}
