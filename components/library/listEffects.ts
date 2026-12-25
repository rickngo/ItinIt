import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import type { Selection } from "../selection/selection";
import type { ActivityView } from "./activityRows";
import type { FocusTarget } from "./CollectionRow";

type Scroller = RefObject<HTMLElement | null>;
type Filter = { query: string; filters: ActivityView["filters"] };

export function useTopAfter(scroller: Scroller, query: string, filters: Filter["filters"]) {
  useLayoutEffect(() => {
    scroller.current?.scrollTo(0, 0);
  }, [scroller, query, filters]);
}

/** Plans that a filter hides, or that a friend deletes, leave the selection. */
export function useVisibleSelection(
  selection: Selection,
  { query, filters }: Filter,
  shown: string[],
  matching: string[],
) {
  const previous = useRef({ query, filters });
  useLayoutEffect(() => {
    const changed = previous.current.query !== query || previous.current.filters !== filters;
    previous.current = { query, filters };
    if (!selection.active || selection.review) return;
    const allowed = new Set(changed ? matching : shown);
    const kept = selection.ids.filter((id) => allowed.has(id));
    if (kept.length !== selection.ids.length) selection.selectAll(kept);
  }, [query, filters, selection, shown, matching]);
}

/** The row that gets the focus may only just be appearing, or still hold an input. */
export function useRowFocus(scroller: Scroller) {
  const [focus, setFocus] = useState<{ target: FocusTarget }>();
  useLayoutEffect(() => {
    if (!focus) return;
    const { target } = focus;
    const button =
      target !== "details" &&
      scroller.current?.querySelector<HTMLButtonElement>(
        `[data-activity="${CSS.escape(target.row)}"] .activity-title`,
      );
    if (button && button.offsetWidth) button.focus();
    else document.querySelector<HTMLElement>(".activity-panel .detail-box")?.focus();
  }, [scroller, focus]);
  return (target: FocusTarget) => setFocus({ target });
}
