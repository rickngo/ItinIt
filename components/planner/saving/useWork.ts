import { useState } from "react";
import { useListener } from "../../ui/hooks/useListener";
import type { Selection } from "../../selection/selection";
import type { ActivityEdits } from "../../library/useActivityEdits";
import type { Overlay } from "../dialogs/overlay";
import type { useVisitPanels } from "../panels/useVisitPanels";

const holds = (overlay: Overlay | null, kinds: Overlay["kind"][]) =>
  !!overlay && kinds.includes(overlay.kind);

/** Whether the traveler is in the middle of something that nothing may replace or lose. */
export function useWork({
  panels,
  edits,
  group,
  overlay,
  asking,
  editingColors,
  pending,
  failing,
  keeping,
  pasted,
}: {
  panels: ReturnType<typeof useVisitPanels>;
  edits: ActivityEdits;
  group: Selection;
  overlay: Overlay | null;
  asking: boolean;
  editingColors: boolean;
  pending: boolean;
  failing: boolean;
  keeping: boolean;
  pasted: boolean;
}) {
  const [typing, setTyping] = useState(false);
  const { panel } = panels;
  const entered = typing || keeping || (!!panel && "unsaved" in panel && !!panel.unsaved);
  const unsaved = entered || !!(edits.drafts.length || panels.drafts.length);
  const losable =
    entered ||
    pending ||
    failing ||
    pasted ||
    !!group.review ||
    edits.hasPending ||
    panels.sessions.some((s) => s.dirty);
  useListener("window", "beforeunload", (event) => event.preventDefault(), { active: losable });
  return {
    typing,
    setTyping,
    entered,
    unsaved,
    inUse:
      pending ||
      entered ||
      group.active ||
      !!group.review ||
      editingColors ||
      asking ||
      edits.drafts.some((d) => !d.error) ||
      holds(overlay, ["separatePlans", "trip-settings", "travelers"]),
    editing:
      !!group.review ||
      editingColors ||
      asking ||
      unsaved ||
      !!panels.active ||
      holds(overlay, ["new", "separatePlans", "trip-settings", "travelers"]),
  };
}
