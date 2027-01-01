"use client";

import type { ItemId } from "@/lib/model";
import type { Planner } from "../usePlanner";
import { RemoveSaved } from "./RemoveSaved";
import { RemoveStay } from "./RemoveStay";
import { RemoveTransport } from "./RemoveTransport";
import { RemoveVisit } from "./RemoveVisit";

/** Asks before something is removed from the calendar or a list, with the same question as its panel. */
export function RemoveItem({
  view,
  saving,
  changes,
  library,
  id,
  close,
}: Pick<Planner, "view" | "saving" | "changes" | "library"> & { id: ItemId; close: () => void }) {
  const { items, trip } = view;
  const activity = trip.activities.find((a) => a.id === id);
  if (activity)
    return <RemoveSaved view={view} saving={saving} library={library} activity={activity} close={close} />;
  const transport = trip.transport.find((t) => t.legs.some((leg) => leg.id === id));
  if (transport)
    return (
      <RemoveTransport
        view={view}
        saving={saving}
        transport={transport}
        close={close}
        remove={() => changes.removeTransport(transport)}
      />
    );
  const item = items.find((row) => row.id === id);
  if (!item || item.kind === "leg") return null;
  const shared = { view, saving, changes, close };
  return item.kind === "stay" ? (
    <RemoveStay {...shared} library={library} item={item} />
  ) : (
    <RemoveVisit {...shared} placed={item} />
  );
}
