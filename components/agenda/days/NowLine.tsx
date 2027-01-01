import { clockLabel } from "@/lib/model";
import type { AgendaState } from "../useAgenda";

export function nowMinute({ dayStart, list, nowPlace }: AgendaState, day: string) {
  return nowPlace?.day === day && (list || nowPlace.minute >= dayStart) ? nowPlace.minute : undefined;
}

export function NowLine({ agenda, minute }: { agenda: AgendaState; minute: number }) {
  const { dayStart, hourHeight, list } = agenda;
  return (
    <div
      className="ag-now"
      role="time"
      style={list ? undefined : { top: ((minute - dayStart) / 60) * hourHeight }}
    >
      <span className={list ? undefined : "ag-sr"}>Now · {clockLabel(minute)}</span>
    </div>
  );
}
