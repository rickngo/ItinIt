import { useState } from "react";
import { Columns2 } from "lucide-react";
import type { ActivityId, SavedActivity } from "@/lib/model";
import { useScoped } from "../ui/hooks/useScoped";

const none: ActivityId[] = [];

export function useComparing(placesToStay: SavedActivity[], viewer: string) {
  const [chosen, choose] = useScoped<ActivityId[]>(viewer, none);
  const [started, start] = useState(false);
  const canCompare = placesToStay.length > 1;
  const picked = chosen.filter((id) => placesToStay.some((placeToStay) => placeToStay.id === id));
  return {
    canCompare,
    comparing: canCompare && started,
    picked,
    pick: (id: ActivityId) =>
      choose(picked.includes(id) ? picked.filter((other) => other !== id) : [...picked, id]),
    clear: () => choose(none),
    start: () => start(true),
    stop: () => {
      start(false);
      choose(none);
    },
  };
}

export function ComparingBar({
  comparison: { clear, picked, stop },
  disabled,
  compare,
}: {
  comparison: ReturnType<typeof useComparing>;
  disabled: boolean;
  compare: (ids: ActivityId[]) => void;
}) {
  return (
    <div className="selection-bar" role="group" aria-label="Places to stay to compare">
      <strong role="status">{picked.length ? picked.length + " selected" : "Select 2 or more"}</strong>
      <button className="activity-link" disabled={!picked.length} onClick={clear}>
        Clear
      </button>
      <button
        className="activity-link"
        disabled={disabled || picked.length < 2}
        onClick={() => {
          compare(picked);
          stop();
        }}
      >
        <Columns2 size={16} />
        <span>Compare places to stay</span>
      </button>
      <button className="activity-link" onClick={stop}>
        Cancel
      </button>
    </div>
  );
}
