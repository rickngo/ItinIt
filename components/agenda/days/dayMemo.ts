import { type ComponentType, memo } from "react";
import { sameFields } from "../../ui/sameFields";
import type { AgendaState } from "../useAgenda";

/** Draws a part of a day again only when something in it changed, so that a drag leaves the other days alone. */
export function dayMemo<Props extends { agenda: AgendaState }>(part: ComponentType<Props>) {
  return memo(part, ({ agenda: before, ...rest }, { agenda: after, ...others }) => {
    return sameFields(before, after) && sameFields(rest, others);
  });
}
