import type { ActivityId } from "@/lib/model";
import { type RefObject, useLayoutEffect } from "react";
import type { ActivityView } from "./activityRows";

type Scroller = RefObject<HTMLElement | null>;

export function useTopAfter(
  scroller: Scroller,
  query: string,
  filters: ActivityView["filters"],
  added?: string,
) {
  useLayoutEffect(() => {
    scroller.current?.scrollTo(0, 0);
  }, [scroller, query, filters, added]);
}

export const focusDetails = () => document.querySelector<HTMLElement>(".activity-panel .detail-box")?.focus();

export function focusRow(scroller: Scroller, id: ActivityId) {
  const title = scroller.current?.querySelector<HTMLElement>(
    `[data-activity="${CSS.escape(id)}"] .activity-title`,
  );
  if (title?.offsetWidth) title.focus();
  else focusDetails();
}
