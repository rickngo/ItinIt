import { type ComponentType, memo } from "react";
import { sameFields } from "../../ui/sameFields";
import type { AgendaState } from "../useAgenda";

export function dayMemo<Props extends { agenda: AgendaState }>(part: ComponentType<Props>) {
  return memo(part, ({ agenda: before, ...rest }, { agenda: after, ...others }) => {
    const { picked: was, ...drawn } = before;
    const { picked, ...drawing } = after;
    return was?.join() === picked?.join() && sameFields(drawn, drawing) && sameFields(rest, others);
  });
}
