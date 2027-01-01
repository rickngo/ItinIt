import { type CSSProperties, type MouseEvent, useState } from "react";
import { duringTrip } from "@/lib/model";
import { AddWindow } from "../../adding/AddWindow";
import { useAnchor } from "../../ui/hooks/useAnchor";
import type { AgendaState } from "../useAgenda";

export function useAddHere(agenda: AgendaState, day: string, from: number) {
  const { canAdd, dayStart, endPress, hourHeight, list, onMenu, planningStart, pressClosesStops } = agenda;
  const { timeAtY, trip } = agenda;
  const [adding, addAt] = useState<number>();
  const anchor = useAnchor("--add");
  const onFreeTime = ({ target, currentTarget }: MouseEvent) =>
    target === currentTarget && duringTrip(trip, day);
  const pressedMinute = ({ clientY, currentTarget }: MouseEvent) =>
    list ? Math.max(planningStart, from) : timeAtY(currentTarget, clientY);
  const top = list || adding === undefined ? undefined : ((adding - dayStart) / 60) * hourHeight;
  return {
    press: (event: MouseEvent) => {
      if (pressClosesStops()) return endPress();
      if (canAdd && onFreeTime(event)) addAt(pressedMinute(event));
    },
    openMenu: (event: MouseEvent<HTMLElement>) =>
      onFreeTime(event) && onMenu(event, { kind: "freeTime", day, minute: pressedMinute(event) }),
    addWindow: adding !== undefined && (
      <>
        <span className="ag-add-here" style={{ anchorName: anchor, top } as CSSProperties} />
        <AddWindow day={day} minute={adding} anchor={anchor} onClose={() => addAt(undefined)} />
      </>
    ),
  };
}
