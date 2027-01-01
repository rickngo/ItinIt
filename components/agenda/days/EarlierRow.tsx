"use client";
import { dayMemo } from "./dayMemo";

import { Sunrise } from "lucide-react";
import { CompactItem } from "../cards/CompactItem";
import type { AgendaState, CalendarState } from "../useAgenda";
import type { EarlierPlan } from "./earlierPlans";
import { RowLabel, ShowMore } from "./FoldingRow";

const none: EarlierPlan[] = [];

type CellProps = { agenda: AgendaState; day: string; plans: EarlierPlan[]; open: boolean };

const EarlierCell = dayMemo(function EarlierCell({ agenda, day, plans, open }: CellProps) {
  return (
    <div className="ag-strip-cell">
      {plans.slice(0, open ? undefined : 1).map(({ item, minute }) => (
        <CompactItem key={item.id} agenda={agenda} item={item} minute={minute} />
      ))}
      {!open && <ShowMore count={plans.length - 1} day={day} onFold={agenda.onEarlier} />}
    </div>
  );
});

export function EarlierRow({ agenda }: { agenda: CalendarState }) {
  const { days, earlier, onEarlier, settings } = agenda;
  const open = !onEarlier || !!settings.openEarlier;
  return (
    <div className="ag-row ag-strip ag-earlier">
      <RowLabel icon={Sunrise} name="Earlier" open={open} onFold={onEarlier} />
      {days.map((day) => (
        <EarlierCell
          key={day}
          agenda={agenda.onDay(day)}
          day={day}
          plans={earlier.get(day) ?? none}
          open={open}
        />
      ))}
    </div>
  );
}
